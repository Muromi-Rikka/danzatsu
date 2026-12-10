import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  TemplateRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/model-picker/model-picker.css";

export interface PickerModel {
  id: string;
  name: string;
  description?: string;
  /** A rendered avatar; the name's first glyph is used without one */
  icon?: TemplateRef<unknown>;
  /** 0–5, shown as the three meters in the menu */
  speed?: number;
  quality?: number;
  cost?: number;
  /** Typical time to the first token, in ms */
  latencyMs?: number;
  /** Dollars per million tokens */
  pricePerM?: number;
}

export type PickerEffort = "low" | "medium" | "high";

export interface ModelPickerProps {
  models: PickerModel[];
  value?: string;
  defaultValue?: string;
  onChange?: (id: string) => void;
  thinking?: boolean;
  defaultThinking?: boolean;
  onThinkingChange?: (on: boolean) => void;
  webSearch?: boolean;
  defaultWebSearch?: boolean;
  onWebSearchChange?: (on: boolean) => void;
  effort?: PickerEffort;
  defaultEffort?: PickerEffort;
  onEffortChange?: (effort: PickerEffort) => void;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  align?: "start" | "end";
  side?: "bottom" | "top";
  className?: string;
}

interface Numbers {
  latency: number;
  price: number;
}

type MeterKey = "speed" | "quality" | "cost";

const EFFORTS: Array<{ id: PickerEffort; label: string }> = [
  { id: "low", label: "Low" },
  { id: "medium", label: "Medium" },
  { id: "high", label: "High" },
];

const EFFORT_MULT: Record<PickerEffort, number> = { low: 1.6, medium: 2.5, high: 4 };

const METERS: Array<{ key: MeterKey; label: string }> = [
  { key: "speed", label: "Speed" },
  { key: "quality", label: "Quality" },
  { key: "cost", label: "Cost" },
];

const easeOutQuart = (t: number): number => 1 - (1 - t) ** 4;

function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

const clamp5 = (value: number | undefined): number =>
  Number.isFinite(value) ? Math.max(0, Math.min(5, Math.round(value as number))) : 0;

const pad2 = (value: number): string => String(value).padStart(2, "0");

function latencyLabel(ms: number): string {
  const seconds = Math.max(0, ms) / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${pad2(Math.floor(seconds % 60))}s`;
  return `${Math.floor(minutes / 60)}h ${pad2(minutes % 60)}m`;
}

function priceLabel(value: number, exact: number): string {
  if (exact > 0 && exact < 0.01) return "<$0.01";
  const digits = Number.isInteger(value) ? 0 : 2;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

const finite = (value: number | undefined): number | undefined =>
  value !== undefined && Number.isFinite(value) ? value : undefined;

const initialOf = (name: string): string => (name.match(/[\p{L}\p{N}]/u)?.[0] ?? "").toUpperCase();

let nextId = 0;

@Component({
  selector: "dz-mdpc-swap",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <span class="ui-mdpc__swap">
      @if (outId()) {
        <span #out class="ui-mdpc__swap-item" data-out aria-hidden="true"></span>
      }
      @for (entryId of [id()]; track entryId) {
        <span #item class="ui-mdpc__swap-item" dir="auto"><ng-content /></span>
      }
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class MdpcSwap {
  readonly id = input.required<string>();
  protected readonly outId = signal<string | null>(null);

  private readonly item = viewChild<ElementRef<HTMLElement>>("item");
  private readonly out = viewChild<ElementRef<HTMLElement>>("out");
  private readonly destroyRef = inject(DestroyRef);
  private shownId = "";
  private last: HTMLElement | null = null;
  private outgoing: HTMLElement | null = null;
  private timer = 0;

  constructor() {
    afterRenderEffect(() => {
      const item = this.item()?.nativeElement;
      const id = this.id();
      if (!item) return;
      if (this.shownId !== "" && this.shownId !== id && this.last) {
        this.outgoing = this.last;
        this.outId.set(id);
        window.clearTimeout(this.timer);
        this.timer = window.setTimeout(() => {
          this.outId.set(null);
          this.outgoing = null;
        }, 260);
      }
      this.shownId = id;
      this.last = item.cloneNode(true) as HTMLElement;
    });

    afterRenderEffect(() => {
      const out = this.out()?.nativeElement;
      const id = this.outId();
      if (!out || !id || !this.outgoing || out.childNodes.length > 0) return;
      out.replaceChildren(
        ...Array.from(this.outgoing.childNodes).map((node) => node.cloneNode(true)),
      );
    });
    this.destroyRef.onDestroy(() => window.clearTimeout(this.timer));
  }
}

@Component({
  selector: "dz-model-picker",
  imports: [NgTemplateOutlet, MdpcSwap],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      #root
      [attr.class]="rootClass()"
      [attr.data-open]="isOpen() ? '' : null"
      [attr.data-align]="align()"
      [attr.data-side]="side()"
      (keydown)="onRootKey($event)"
      (focusout)="onRootFocusOut($event)"
    >
      <button
        #trigger
        type="button"
        class="ui-mdpc__trigger"
        aria-haspopup="dialog"
        [attr.aria-expanded]="isOpen()"
        [attr.aria-controls]="menuId"
        [attr.aria-label]="triggerLabel()"
        (click)="toggleTrigger()"
        (keydown)="onTriggerKey($event)"
      >
        @if (selected(); as model) {
          <span class="ui-mdpc__glyph" aria-hidden="true">
            @if (model.icon) {
              <ng-container *ngTemplateOutlet="model.icon" />
            } @else {
              {{ initialOf(model.name) }}
            }
          </span>
        }
        <span class="ui-mdpc__name" [attr.title]="selected()?.name ?? null">
          <dz-mdpc-swap [id]="selected()?.id ?? 'none'">{{
            selected()?.name ?? "Choose a model"
          }}</dz-mdpc-swap>
        </span>
        <span class="ui-mdpc__flag" [attr.data-on]="thinkingOn() ? '' : null" aria-hidden="true">
          <span>
            <svg width="16" height="16" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path
                d="M5.3 10.6h3.4M5.8 12.3h2.4M7 1.7a3.9 3.9 0 0 0-2.3 7c.4.3.6.7.6 1.1v.1h3.4v-.1c0-.4.2-.8.6-1.1A3.9 3.9 0 0 0 7 1.7Z"
                stroke="currentColor"
                stroke-width="1.2"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </span>
        </span>
        <svg
          class="ui-mdpc__chevron"
          width="14"
          height="14"
          viewBox="0 0 12 12"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="m3 4.5 3 3 3-3"
            stroke="currentColor"
            stroke-width="1.2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </button>
      <div
        #drawer
        [attr.id]="menuId"
        class="ui-mdpc__pop"
        [attr.style]="drawerStyle()"
        role="dialog"
        aria-label="Model settings"
        [attr.inert]="isOpen() ? null : ''"
      >
        <div class="ui-mdpc__card">
          <div class="ui-mdpc__head" aria-hidden="true">
            <span>Model</span>
            <span class="ui-mdpc__cols">
              @for (meter of meters; track meter.key) {
                <span>{{ meter.label }}</span>
              }
            </span>
          </div>
          @if (models().length === 0) {
            <div class="ui-mdpc__empty">No models available</div>
          }
          <div
            #list
            class="ui-mdpc__list"
            role="listbox"
            aria-label="Model"
            tabindex="0"
            [attr.aria-activedescendant]="isOpen() ? activeId() : null"
            [attr.data-pointing]="pointing() ? '' : null"
            (keydown)="onListKey($event)"
            (pointerout)="onListOut($event)"
          >
            @for (model of models(); track model.id) {
              <div
                [attr.id]="optionId($index)"
                role="option"
                [attr.aria-selected]="$index === selectedAt()"
                [attr.aria-label]="optionLabel(model)"
                class="ui-mdpc__option"
                [attr.data-active]="$index === activeAt() ? '' : null"
                [attr.data-lit]="model.id === active()?.id ? '' : null"
                (pointerover)="onOptionPoint($event, $index)"
                (click)="pick($index)"
              >
                <span class="ui-mdpc__glyph" aria-hidden="true">
                  @if (model.icon) {
                    <ng-container *ngTemplateOutlet="model.icon" />
                  } @else {
                    {{ initialOf(model.name) }}
                  }
                </span>
                <span class="ui-mdpc__text">
                  <span class="ui-mdpc__title">
                    <span class="ui-mdpc__title-name" dir="auto" [attr.title]="model.name">
                      {{ model.name }}
                    </span>
                    @if ($index === selectedAt()) {
                      <svg
                        class="ui-mdpc__check"
                        width="16"
                        height="16"
                        viewBox="0 0 14 14"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="m3.4 7.3 2.4 2.4 4.8-5.2"
                          stroke="currentColor"
                          stroke-width="1.3"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                        />
                      </svg>
                    }
                  </span>
                  @if (model.description) {
                    <span class="ui-mdpc__desc" dir="auto" [attr.title]="model.description">
                      {{ model.description }}
                    </span>
                  }
                </span>
                @if (meteredModel(model)) {
                  <span class="ui-mdpc__bars" aria-hidden="true">
                    @for (meter of meters; track meter.key) {
                      <span class="ui-mdpc__meter" [attr.style]="meterStyle($index)">
                        @for (seg of segments; track seg) {
                          <span
                            class="ui-mdpc__seg"
                            [attr.data-on]="seg < levelOf(model, meter.key) ? '' : null"
                            [attr.style]="segStyle(seg)"
                          ></span>
                        }
                      </span>
                    }
                  </span>
                } @else {
                  <span class="ui-mdpc__varies" aria-hidden="true">Varies</span>
                }
              </div>
            }
          </div>
          <div class="ui-mdpc__settings">
            <button
              type="button"
              role="switch"
              [attr.aria-checked]="thinkingOn()"
              class="ui-mdpc__toggle"
              (click)="toggleThinking()"
            >
              <span class="ui-mdpc__toggle-icon">
                <svg width="16" height="16" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                  <path
                    d="M5.3 10.6h3.4M5.8 12.3h2.4M7 1.7a3.9 3.9 0 0 0-2.3 7c.4.3.6.7.6 1.1v.1h3.4v-.1c0-.4.2-.8.6-1.1A3.9 3.9 0 0 0 7 1.7Z"
                    stroke="currentColor"
                    stroke-width="1.2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </span>
              <span class="ui-mdpc__toggle-label">Extended thinking</span>
              <span class="ui-mdpc__switch" aria-hidden="true"></span>
            </button>
            <div
              class="ui-mdpc__fold"
              [attr.data-open]="thinkingOn() ? '' : null"
              [attr.inert]="thinkingOn() ? null : ''"
            >
              <div class="ui-mdpc__clip">
                <div class="ui-mdpc__effort">
                  <span class="ui-mdpc__effort-label" [attr.id]="effortLabelId">Effort</span>
                  <div
                    #segmented
                    class="ui-mdpc__segmented"
                    role="radiogroup"
                    [attr.aria-labelledby]="effortLabelId"
                    [attr.style]="segmentedStyle()"
                    (keydown)="onEffortKey($event)"
                  >
                    <span class="ui-mdpc__thumb" aria-hidden="true"></span>
                    @for (entry of efforts; track entry.id) {
                      <button
                        type="button"
                        role="radio"
                        [attr.aria-checked]="entry.id === effortLevel()"
                        [attr.tabindex]="entry.id === effortLevel() ? 0 : -1"
                        [attr.data-effort]="entry.id"
                        class="ui-mdpc__seg-btn"
                        (click)="setEffort(entry.id)"
                      >
                        {{ entry.label }}
                      </button>
                    }
                  </div>
                </div>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              [attr.aria-checked]="searchOn()"
              class="ui-mdpc__toggle"
              (click)="toggleSearch()"
              (pointerover)="onSearchPoint($event)"
              (pointerout)="onSearchOut($event)"
              (focusin)="hint.set('search')"
              (focusout)="hint.set(null)"
            >
              <span class="ui-mdpc__toggle-icon">
                <svg width="16" height="16" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                  <circle
                    cx="7"
                    cy="7"
                    r="5.3"
                    stroke="currentColor"
                    stroke-width="1.2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                  <path
                    d="M1.9 7h10.2M7 1.7c1.4 1.5 2 3.3 2 5.3s-.6 3.8-2 5.3c-1.4-1.5-2-3.3-2-5.3s.6-3.8 2-5.3Z"
                    stroke="currentColor"
                    stroke-width="1.2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </span>
              <span class="ui-mdpc__toggle-label">Web search</span>
              <span class="ui-mdpc__switch" aria-hidden="true"></span>
            </button>
          </div>
        </div>
        <div class="ui-mdpc__foot">
          <span class="ui-mdpc__caption" aria-hidden="true">
            <dz-mdpc-swap [id]="captionKey()">
              @if (hint() === "search") {
                {{ searchCaption() }}
              } @else if (!metered()) {
                {{ plainCaption() }}
              } @else {
                @if (hasLatency()) {
                  <span
                    >~<b>{{ latencyText() }}</b> first token</span
                  >
                }
                @if (hasLatency() && hasPrice()) {
                  <span class="ui-mdpc__dot"> · </span>
                }
                @if (hasPrice()) {
                  <span
                    ><b>{{ priceText() }}</b> / M tokens</span
                  >
                }
              }
            </dz-mdpc-swap>
          </span>
          <span class="ui-mdpc__keys" aria-hidden="true">
            <kbd>↑↓</kbd>
            <kbd>↵</kbd>
          </span>
          <span class="ui-mdpc__sr" aria-live="polite">
            {{ isOpen() ? announced() : "" }}
          </span>
        </div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModelPicker {
  readonly models = input.required<PickerModel[]>();
  readonly value = input<string>();
  readonly defaultValue = input<string>();
  readonly thinking = input<boolean>();
  readonly defaultThinking = input(false);
  readonly webSearch = input<boolean>();
  readonly defaultWebSearch = input(false);
  readonly effort = input<PickerEffort>();
  readonly defaultEffort = input<PickerEffort>("medium");
  readonly open = input<boolean>();
  readonly defaultOpen = input(false);
  readonly align = input<"start" | "end">("start");
  readonly side = input<"bottom" | "top">("bottom");
  readonly className = input("");

  readonly onChange = output<string>();
  readonly onThinkingChange = output<boolean>();
  readonly onWebSearchChange = output<boolean>();
  readonly onEffortChange = output<PickerEffort>();
  readonly onOpenChange = output<boolean>();

  protected readonly efforts = EFFORTS;
  protected readonly meters = METERS;
  protected readonly segments = [0, 1, 2, 3, 4];

  private readonly uid = `dz-mdpc-${nextId++}`;
  protected readonly menuId = `${this.uid}-menu`;
  protected readonly effortLabelId = `${this.uid}-effort`;

  private readonly root = viewChild<ElementRef<HTMLDivElement>>("root");
  private readonly triggerElement = viewChild<ElementRef<HTMLButtonElement>>("trigger");
  private readonly drawer = viewChild<ElementRef<HTMLDivElement>>("drawer");
  private readonly list = viewChild<ElementRef<HTMLDivElement>>("list");
  private readonly segmented = viewChild<ElementRef<HTMLDivElement>>("segmented");

  private readonly picked = useChange<string | undefined>(
    () => this.value(),
    () => this.defaultValue() ?? this.models()[0]?.id,
    (id) => {
      if (id !== undefined) this.onChange.emit(id);
    },
  );
  private readonly thinkingState = useChange<boolean>(
    () => this.thinking(),
    () => this.defaultThinking(),
    (on) => this.onThinkingChange.emit(on),
  );
  private readonly searchState = useChange<boolean>(
    () => this.webSearch(),
    () => this.defaultWebSearch(),
    (on) => this.onWebSearchChange.emit(on),
  );
  private readonly effortState = useChange<PickerEffort>(
    () => this.effort(),
    () => this.defaultEffort(),
    (level) => this.onEffortChange.emit(level),
  );
  private readonly openState = useChange<boolean>(
    () => this.open(),
    () => this.defaultOpen(),
    (next) => this.onOpenChange.emit(next),
  );

  protected readonly pointing = signal(false);
  protected readonly hint = signal<"search" | null>(null);
  protected readonly activeAt = signal(0);
  protected readonly shift = signal(0);
  protected readonly thumb = signal<{ x: number; w: number } | null>(null);
  protected readonly animated = signal<Numbers>({ latency: 0, price: 0 });

  private wasOpen = false;
  private seeded = false;

  protected readonly currentValue = (): string | undefined => this.picked.value();
  protected readonly thinkingOn = (): boolean => this.thinkingState.value();
  protected readonly searchOn = (): boolean => this.searchState.value();
  protected readonly effortLevel = (): PickerEffort => this.effortState.value();
  protected readonly isOpen = (): boolean => this.openState.value();

  protected readonly rootClass = computed(() => cn("ui-mdpc", this.className()));

  protected readonly selectedAt = computed(() =>
    Math.max(
      0,
      this.models().findIndex((model) => model.id === this.currentValue()),
    ),
  );
  protected readonly selected = computed<PickerModel | undefined>(
    () => this.models()[this.selectedAt()],
  );
  protected readonly active = computed<PickerModel | undefined>(
    () => this.models()[this.pointing() ? this.activeAt() : this.selectedAt()] ?? this.selected(),
  );

  protected readonly latency = computed(() => finite(this.active()?.latencyMs));
  protected readonly price = computed(() => finite(this.active()?.pricePerM));
  protected readonly mult = computed(() =>
    this.thinkingOn() ? EFFORT_MULT[this.effortLevel()] : 1,
  );
  protected readonly latencyWithEffort = computed(() => (this.latency() ?? 0) * this.mult());
  protected readonly pricePerM = computed(() => this.price() ?? 0);
  protected readonly metered = computed(
    () => this.latency() !== undefined || this.price() !== undefined,
  );

  protected readonly triggerLabel = computed(
    () =>
      `Model: ${this.selected()?.name ?? "none"}${this.thinkingOn() ? ", extended thinking" : ""}`,
  );

  protected readonly hasLatency = computed(() => this.latency() !== undefined);
  protected readonly hasPrice = computed(() => this.price() !== undefined);

  protected readonly latencyText = computed(() =>
    latencyLabel(this.animated().latency ?? this.latencyWithEffort()),
  );
  protected readonly priceText = computed(() =>
    priceLabel(this.animated().price ?? this.pricePerM(), this.price() ?? 0),
  );

  protected readonly searchCaption = computed(() =>
    this.searchOn()
      ? "Looks things up on the web when it helps"
      : "Answers from what it already knows",
  );

  protected readonly captionKey = computed(() => {
    if (this.hint() === "search") return `search-${this.searchOn()}`;
    const active = this.active();
    if (!this.metered()) return `plain-${active?.id}`;
    return "stats";
  });

  protected readonly plainCaption = computed(() => {
    const active = this.active();
    return active?.description ?? active?.name ?? "";
  });

  protected readonly announced = computed(() => {
    if (this.hint() === "search") return this.searchCaption();
    const active = this.active();
    if (!this.metered()) return `${active?.name ?? ""}: ${this.plainCaption()}`;
    const spoken: string[] = [];
    if (this.latency() !== undefined) {
      spoken.push(`about ${latencyLabel(this.latencyWithEffort())} to the first token`);
    }
    if (this.price() !== undefined) {
      const price = this.price()!;
      spoken.push(`${priceLabel(price, price)} per million tokens`);
    }
    return `${active?.name ?? ""}: ${spoken.join(", ")}`;
  });

  protected readonly drawerStyle = computed(() => {
    const shift = this.shift();
    return shift ? cssText({ translate: `${shift}px 0` }) : null;
  });

  protected readonly segmentedStyle = computed(() => {
    const thumb = this.thumb();
    return thumb ? cssText({ "--x": `${thumb.x}px`, "--w": `${thumb.w}px` }) : null;
  });

  constructor() {
    effect(() => {
      const open = this.isOpen();
      if (open && !this.wasOpen) {
        this.activeAt.set(this.selectedAt());
        this.pointing.set(false);
      }
      this.wasOpen = open;
    });

    effect((onCleanup) => {
      const open = this.isOpen();
      const alignment = this.align();
      if (!open) return;
      const fit = (): void => {
        const rect = this.triggerElement()?.nativeElement.getBoundingClientRect();
        const width = this.drawer()?.nativeElement.offsetWidth ?? 0;
        if (!rect || !width) return;
        const viewport = document.documentElement.clientWidth;
        const left = alignment === "end" ? rect.right - width : rect.left;
        this.shift.set(
          left < 12
            ? 12 - left
            : left + width > viewport - 12
              ? Math.min(0, viewport - 12 - (left + width))
              : 0,
        );
      };
      fit();
      window.addEventListener("resize", fit);
      onCleanup(() => window.removeEventListener("resize", fit));
    });

    effect((onCleanup) => {
      if (!this.isOpen()) return;
      const close = (event: PointerEvent): void => {
        if (!this.root()?.nativeElement.contains(event.target as Node)) this.setOpen(false);
      };
      document.addEventListener("pointerdown", close);
      onCleanup(() => document.removeEventListener("pointerdown", close));
    });

    effect(() => {
      const list = this.list()?.nativeElement;
      const option = list?.children[this.activeAt()] as HTMLElement | undefined;
      if (this.isOpen() && list && option) {
        if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop;
        else if (option.offsetTop + option.offsetHeight > list.scrollTop + list.clientHeight) {
          list.scrollTop = option.offsetTop + option.offsetHeight - list.clientHeight;
        }
      }
    });

    afterRenderEffect(() => {
      this.effortLevel();
      this.isOpen();
      this.thinkingOn();
      const activeButton = this.segmented()?.nativeElement.querySelector(
        `[data-effort="${this.effortLevel()}"]`,
      ) as HTMLElement | null;
      if (activeButton) this.thumb.set({ x: activeButton.offsetLeft, w: activeButton.offsetWidth });
    });

    effect((onCleanup) => {
      const goal: Numbers = {
        latency: this.latencyWithEffort(),
        price: this.pricePerM(),
      };
      const from = untracked(this.animated);
      if (!this.seeded) {
        this.seeded = true;
        this.animated.set(goal);
        return;
      }
      if (reducedMotion() || (from.latency === goal.latency && from.price === goal.price)) {
        this.animated.set(goal);
        return;
      }
      const startedAt = performance.now();
      let frame = 0;
      const tick = (now: number): void => {
        const t = Math.min(1, (now - startedAt) / 560);
        const eased = easeOutQuart(t);
        this.animated.set({
          latency: from.latency + (goal.latency - from.latency) * eased,
          price: from.price + (goal.price - from.price) * eased,
        });
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      onCleanup(() => cancelAnimationFrame(frame));
    });
  }

  protected readonly initialOf = initialOf;

  protected optionId(at: number): string {
    return `${this.uid}-opt-${at}`;
  }

  protected activeId(): string | undefined {
    return this.models()[this.activeAt()] ? this.optionId(this.activeAt()) : undefined;
  }

  protected meteredModel(model: PickerModel): boolean {
    return model.speed !== undefined || model.quality !== undefined || model.cost !== undefined;
  }

  protected levelOf(model: PickerModel, key: MeterKey): number {
    return clamp5(model[key]);
  }

  protected optionLabel(model: PickerModel): string {
    return `${model.name}${model.description ? `, ${model.description}` : ""}${
      this.meteredModel(model)
        ? `. Speed ${clamp5(model.speed)}, quality ${clamp5(model.quality)}, cost ${clamp5(model.cost)} of 5`
        : ""
    }`;
  }

  protected meterStyle(column: number): string {
    return cssText({ "--c": column });
  }

  protected segStyle(seg: number): string {
    return cssText({ "--s": seg });
  }

  private focusInPicker(): boolean {
    return this.root()?.nativeElement.contains(document.activeElement) ?? false;
  }

  protected setOpen(next: boolean, focus?: "list" | "trigger"): void {
    if (next !== this.isOpen()) {
      if (next) {
        this.activeAt.set(this.selectedAt());
        this.pointing.set(false);
      } else {
        this.hint.set(null);
      }
      this.openState.set(next);
    }
    if (focus === "list") {
      requestAnimationFrame(() => this.list()?.nativeElement.focus({ preventScroll: true }));
    }
    if (focus === "trigger") this.triggerElement()?.nativeElement.focus({ preventScroll: true });
  }

  protected toggleTrigger(): void {
    this.setOpen(!this.isOpen(), this.isOpen() ? undefined : "list");
  }

  protected pick(at: number): void {
    const model = this.models()[at];
    if (!model) return;
    if (model.id !== this.currentValue()) this.picked.set(model.id);
    this.setOpen(false, this.focusInPicker() ? "trigger" : undefined);
  }

  protected toggleThinking(): void {
    const next = !this.thinkingOn();
    this.thinkingState.set(next);
  }

  protected toggleSearch(): void {
    const next = !this.searchOn();
    this.searchState.set(next);
  }

  protected setEffort(next: PickerEffort): void {
    if (next !== this.effortLevel()) this.effortState.set(next);
  }

  protected onOptionPoint(event: PointerEvent, at: number): void {
    if (event.pointerType !== "mouse") return;
    const from = event.relatedTarget;
    if (from instanceof Node && event.currentTarget instanceof Node) {
      if (event.currentTarget.contains(from)) return;
    }
    this.activeAt.set(at);
    this.pointing.set(true);
  }

  protected onListOut(event: PointerEvent): void {
    const to = event.relatedTarget;
    const list = event.currentTarget;
    if (to instanceof Node && list instanceof Node && list.contains(to)) return;
    this.pointing.set(false);
  }

  protected onSearchPoint(event: PointerEvent): void {
    if (event.pointerType !== "mouse") return;
    const from = event.relatedTarget;
    const toggle = event.currentTarget;
    if (from instanceof Node && toggle instanceof Node && toggle.contains(from)) return;
    this.hint.set("search");
  }

  protected onSearchOut(event: PointerEvent): void {
    const to = event.relatedTarget;
    const toggle = event.currentTarget;
    if (to instanceof Node && toggle instanceof Node && toggle.contains(to)) return;
    this.hint.set(null);
  }

  protected onTriggerKey(event: KeyboardEvent): void {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      this.setOpen(true, "list");
    }
  }

  protected onListKey(event: KeyboardEvent): void {
    const count = this.models().length;
    if (!count) return;
    const at = this.activeAt();
    const move = (next: number): void => {
      event.preventDefault();
      this.activeAt.set(((next % count) + count) % count);
      this.pointing.set(true);
    };
    if (event.key === "ArrowDown") move(at + 1);
    else if (event.key === "ArrowUp") move(at - 1);
    else if (event.key === "Home") move(0);
    else if (event.key === "End") move(count - 1);
    else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      this.pick(at);
    }
  }

  protected onEffortKey(event: KeyboardEvent): void {
    const at = EFFORTS.findIndex((entry) => entry.id === this.effortLevel());
    const direction =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    if (!direction) return;
    event.preventDefault();
    const next = EFFORTS[(at + direction + EFFORTS.length) % EFFORTS.length]!;
    this.setEffort(next.id);
    this.root()?.nativeElement.querySelector<HTMLElement>(`[data-effort="${next.id}"]`)?.focus();
  }

  protected onRootKey(event: KeyboardEvent): void {
    if (event.key === "Escape" && this.isOpen()) {
      event.stopPropagation();
      this.setOpen(false, "trigger");
    }
  }

  protected onRootFocusOut(event: FocusEvent): void {
    const related = event.relatedTarget as Node | null;
    if (this.isOpen() && related && !this.root()?.nativeElement.contains(related)) {
      this.setOpen(false);
    }
  }
}
