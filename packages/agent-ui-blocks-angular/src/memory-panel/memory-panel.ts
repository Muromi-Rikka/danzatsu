import { NgTemplateOutlet } from "@angular/common";
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from "@angular/core";
import { Input as UiInput } from "@ui-sdk/angular/input";
import { Radio as UiRadio, RadioGroup as UiRadioGroup } from "@ui-sdk/angular/radio";
import { Switch as UiSwitch } from "@ui-sdk/angular/switch";
import { Textarea as UiTextarea } from "@ui-sdk/angular/textarea";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import { useChange } from "../lib/use-change";
import "@danzatsu/agent-ui-core/css/memory-panel/memory-panel.css";

export interface Memory {
  id: string;
  text: string;
  category: string;
  source?: string;
  date?: string;
  paused?: boolean;
}

export interface MemoryPanelProps {
  memories: Memory[];
  onChange?: (memories: Memory[]) => void;
  onAdd?: (memory: Memory) => void;
  onEdit?: (id: string, text: string) => void;
  onPause?: (id: string, paused: boolean) => void;
  onForget?: (id: string) => void;
  onRestore?: (memory: Memory) => void;
  enabled?: boolean;
  defaultEnabled?: boolean;
  onEnabledChange?: (enabled: boolean) => void;
  categories?: string[];
  title?: string;
  maxHeight?: number;
  undoFor?: number;
  addedSource?: string;
  action?: { label: string; onClick: () => void };
  className?: string;
}

type CaptionKind = "forgot" | "editing" | "adding" | "hot" | "off" | "count";

interface CaptionView {
  key: string;
  kind: CaptionKind;
  quote?: string;
  category?: string;
  paused?: boolean;
  on?: boolean;
  total?: number;
  pausedCount?: number;
}

const LEAVE_MS = 320;
const SWAP_MS = 260;
const FOCUS_MS = 20;

let nextPanelId = 0;

const today = () =>
  new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(Date.now());

const newMemoryId = (count: number) => `mem-${Date.now()}-${count}`;

const escapeId = (value: string) =>
  typeof CSS !== "undefined" && typeof CSS.escape === "function"
    ? CSS.escape(value)
    : value.replace(/["\\]/g, "\\$&");

@Component({
  selector: "dz-memory-panel",
  imports: [NgTemplateOutlet, UiInput, UiRadio, UiRadioGroup, UiSwitch, UiTextarea],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      #panel
      role="group"
      [attr.aria-labelledby]="titleId"
      [attr.class]="rootClass()"
      [attr.style]="rootStyle()"
      [attr.data-off]="on() ? null : ''"
    >
      <div class="ui-mpc__card">
        <div class="ui-mpc__head">
          <span [attr.id]="titleId" class="ui-mpc__title" [attr.title]="title()">{{
            title()
          }}</span>
          <span class="ui-mpc__count" aria-hidden="true">{{ list().length }}</span>
          <button
            uiSwitch
            type="button"
            class="ui-mpc__switch"
            [checked]="on()"
            [attr.aria-controls]="titleId + '-note'"
            (checkedChange)="setOn($event)"
          >
            <span class="ui-mpc__switch-label">Use memory</span>
            <span class="ui-mpc__track" aria-hidden="true">
              <span class="ui-mpc__knob"></span>
            </span>
          </button>
        </div>

        <div
          [attr.id]="titleId + '-note'"
          class="ui-mpc__fold"
          [attr.data-open]="on() ? null : ''"
          [attr.inert]="on() ? '' : null"
        >
          <div class="ui-mpc__clip">
            <p class="ui-mpc__note">
              <svg viewBox="0 0 16 16" class="ui-mpc__glyph" data-solid="" aria-hidden="true">
                <path
                  d="M8 1.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13Zm0 5.4a.6.6 0 0 0-.6.6v3.6a.6.6 0 0 0 1.2 0V7.5a.6.6 0 0 0-.6-.6Zm0-2.3a.8.8 0 1 0 0 1.6.8.8 0 0 0 0-1.6Z"
                  fill-rule="evenodd"
                />
              </svg>
              <span>
                The assistant won't use or save memories in new chats. Nothing here is deleted.
              </span>
            </p>
          </div>
        </div>

        <div class="ui-mpc__filters" [attr.data-searching]="searching() ? '' : null">
          <div
            #chips
            uiRadioGroup
            class="ui-mpc__chips"
            aria-label="Category"
            [attr.data-more]="chipsMore() ? '' : null"
            [attr.inert]="searching() ? '' : null"
            [value]="filterValue()"
            (valueChange)="setFilter($event)"
          >
            <button uiRadio type="button" value="all" class="ui-mpc__chip">
              All
              <span class="ui-mpc__chip-count">{{ list().length }}</span>
            </button>
            @for (group of chipGroups(); track group) {
              @let index = groups().indexOf(group);
              <button
                uiRadio
                type="button"
                [value]="indexValue(group)"
                class="ui-mpc__chip"
                [attr.data-linked]="linkedCategory() === group ? '' : null"
              >
                {{ group || "Other" }}
                <span class="ui-mpc__chip-count">{{ countOf(group) }}</span>
              </button>
            }
          </div>

          <div class="ui-mpc__search" [attr.inert]="searching() ? null : ''">
            <svg viewBox="0 0 16 16" class="ui-mpc__glyph" aria-hidden="true">
              <path
                d="M7.2 11.9a4.7 4.7 0 1 0 0-9.4 4.7 4.7 0 0 0 0 9.4ZM10.6 10.6l2.9 2.9"
                fill-rule="evenodd"
              />
            </svg>
            <input
              uiInput
              class="ui-mpc__input"
              placeholder="Search memories"
              aria-label="Search memories"
              type="text"
              [value]="query()"
              (valueChange)="query.set($event)"
              (keydown)="onSearchKeydown($event)"
            />
            <button
              type="button"
              class="ui-mpc__icon"
              aria-label="Close search"
              (click)="closeSearch()"
            >
              <svg viewBox="0 0 16 16" class="ui-mpc__glyph" aria-hidden="true">
                <path d="m4.5 4.5 7 7m0-7-7 7" fill-rule="evenodd" />
              </svg>
            </button>
          </div>

          <button
            type="button"
            class="ui-mpc__icon ui-mpc__search-open"
            aria-label="Search memories"
            [attr.aria-expanded]="searching()"
            (click)="openSearch()"
          >
            <svg viewBox="0 0 16 16" class="ui-mpc__glyph" aria-hidden="true">
              <path
                d="M7.2 11.9a4.7 4.7 0 1 0 0-9.4 4.7 4.7 0 0 0 0 9.4ZM10.6 10.6l2.9 2.9"
                fill-rule="evenodd"
              />
            </svg>
          </button>
        </div>

        <div class="ui-mpc__list">
          @for (group of groups(); track group; let groupIndex = $index) {
            @let groupOpen = active() === null || active() === groupIndex;
            <section
              class="ui-mpc__fold"
              [attr.data-open]="groupOpen ? '' : null"
              [attr.inert]="groupOpen ? null : ''"
              [attr.aria-label]="group || 'Other'"
            >
              <div class="ui-mpc__clip">
                <h3 class="ui-mpc__group" dir="auto">{{ group || "Other" }}</h3>
                <ul class="ui-mpc__items">
                  @for (memory of memoriesOf(group); track memory.id) {
                    @let isLeaving = leaving()?.id === memory.id;
                    @let gone = isLeaving || forgotten()?.memory?.id === memory.id;
                    @let rowOpen = !gone && matches(memory);
                    @let isEditing = editing() === memory.id;
                    <li
                      class="ui-mpc__fold ui-mpc__fold--row"
                      [attr.data-open]="rowOpen ? '' : null"
                      [attr.data-leaving]="isLeaving ? '' : null"
                      [attr.inert]="rowOpen ? null : ''"
                    >
                      <div class="ui-mpc__clip">
                        <div
                          class="ui-mpc__item"
                          [attr.data-memory]="memory.id"
                          [attr.data-paused]="memory.paused ? '' : null"
                          [attr.data-editing]="isEditing ? '' : null"
                          [attr.data-hot]="hot() === memory.id ? '' : null"
                          (pointerenter)="onPointerEnter($event, memory.id)"
                          (focusin)="hot.set(memory.id)"
                          (focusout)="onFocusOut($event, memory.id)"
                        >
                          @if (isEditing) {
                            <textarea
                              #editRef
                              uiTextarea
                              class="ui-mpc__edit"
                              rows="1"
                              dir="auto"
                              aria-label="Edit memory"
                              [value]="draft()"
                              (valueChange)="draft.set($event)"
                              (keydown)="onEditKeydown($event)"
                            ></textarea>
                          } @else {
                            <p class="ui-mpc__text" dir="auto">{{ memory.text }}</p>
                          }
                          <div class="ui-mpc__meta">
                            @if (memory.source || memory.date) {
                              <span class="ui-mpc__source">
                                @if (memory.source) {
                                  <span
                                    class="ui-mpc__source-name"
                                    dir="auto"
                                    [attr.title]="memory.source"
                                  >
                                    {{ memory.source }}
                                  </span>
                                }
                                @if (memory.source && memory.date) {
                                  <span class="ui-mpc__dot">{{ " · " }}</span>
                                }
                                @if (memory.date) {
                                  <span class="ui-mpc__date">{{ memory.date }}</span>
                                }
                              </span>
                            }
                            @if (isEditing) {
                              <span class="ui-mpc__acts ui-mpc__acts--edit">
                                <button
                                  type="button"
                                  class="ui-mpc__text-btn"
                                  (click)="cancelEdit()"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  class="ui-mpc__text-btn ui-mpc__text-btn--main"
                                  [disabled]="draft().trim().length === 0"
                                  (click)="saveEdit()"
                                >
                                  Save
                                </button>
                              </span>
                            } @else {
                              <span
                                class="ui-mpc__tag"
                                [attr.aria-hidden]="memory.paused ? 'false' : 'true'"
                                [attr.data-on]="memory.paused ? '' : null"
                              >
                                Paused
                              </span>
                              <span class="ui-mpc__acts">
                                <button
                                  type="button"
                                  class="ui-mpc__icon"
                                  data-act="edit"
                                  [attr.aria-label]="'Edit “' + memory.text + '”'"
                                  title="Edit"
                                  (click)="beginEdit(memory)"
                                >
                                  <svg viewBox="0 0 16 16" class="ui-mpc__glyph" aria-hidden="true">
                                    <path
                                      d="M9.8 3.7l2.5 2.5M3 13l.6-3 6.9-6.9a1.4 1.4 0 0 1 2 0l.4.4a1.4 1.4 0 0 1 0 2L6 12.4 3 13Z"
                                      fill-rule="evenodd"
                                    />
                                  </svg>
                                </button>
                                <button
                                  type="button"
                                  class="ui-mpc__icon"
                                  data-act="pause"
                                  [attr.aria-label]="
                                    (memory.paused ? 'Resume' : 'Pause') + ' “' + memory.text + '”'
                                  "
                                  [attr.title]="memory.paused ? 'Resume' : 'Pause'"
                                  (click)="pause(memory)"
                                >
                                  <span class="ui-mpc__icon-swap">
                                    @if (memory.paused) {
                                      <svg
                                        viewBox="0 0 16 16"
                                        class="ui-mpc__glyph"
                                        data-solid=""
                                        aria-hidden="true"
                                      >
                                        <path
                                          d="M4.8 2.9a.8.8 0 0 1 1.2-.7l7 5.1a.8.8 0 0 1 0 1.4l-7 5.1a.8.8 0 0 1-1.2-.7V2.9Z"
                                          fill-rule="evenodd"
                                        />
                                      </svg>
                                    } @else {
                                      <svg
                                        viewBox="0 0 16 16"
                                        class="ui-mpc__glyph"
                                        data-solid=""
                                        aria-hidden="true"
                                      >
                                        <path
                                          d="M4.5 3.5a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-9Zm4 0a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-9Z"
                                          fill-rule="evenodd"
                                        />
                                      </svg>
                                    }
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  class="ui-mpc__icon ui-mpc__icon--forget"
                                  data-act="forget"
                                  [attr.aria-label]="'Forget “' + memory.text + '”'"
                                  title="Forget"
                                  (click)="forget(memory)"
                                >
                                  <svg viewBox="0 0 16 16" class="ui-mpc__glyph" aria-hidden="true">
                                    <path
                                      d="M2.5 4.5h11M6.5 4.5V3.2a.7.7 0 0 1 .7-.7h1.6a.7.7 0 0 1 .7.7v1.3M4 4.5l.6 8a1.1 1.1 0 0 0 1.1 1h4.6a1.1 1.1 0 0 0 1.1-1l.6-8M6.8 7.2v3.6M9.2 7.2v3.6"
                                      fill-rule="evenodd"
                                    />
                                  </svg>
                                </button>
                              </span>
                            }
                          </div>
                        </div>
                      </div>
                    </li>
                  }
                </ul>
              </div>
            </section>
          }
          <div
            class="ui-mpc__fold"
            [attr.data-open]="visibleCount() === 0 ? '' : null"
            [attr.inert]="visibleCount() === 0 ? null : ''"
          >
            <div class="ui-mpc__clip">
              <p class="ui-mpc__empty" dir="auto">{{ emptyLine() }}</p>
            </div>
          </div>
        </div>

        <div class="ui-mpc__bottom">
          <div
            class="ui-mpc__fold"
            [attr.data-open]="adding() ? null : ''"
            [attr.inert]="adding() ? '' : null"
          >
            <div class="ui-mpc__clip">
              <button
                type="button"
                class="ui-mpc__add"
                [attr.aria-expanded]="adding()"
                [attr.aria-controls]="titleId + '-new'"
                (click)="openAdd()"
              >
                <svg viewBox="0 0 16 16" class="ui-mpc__glyph" aria-hidden="true">
                  <path d="M8 3.5v9M3.5 8h9" fill-rule="evenodd" />
                </svg>
                New memory
              </button>
            </div>
          </div>
          <div
            [attr.id]="titleId + '-new'"
            class="ui-mpc__fold"
            [attr.data-open]="adding() ? '' : null"
            [attr.inert]="adding() ? null : ''"
          >
            <div class="ui-mpc__clip">
              <div class="ui-mpc__new">
                <textarea
                  #newRef
                  uiTextarea
                  class="ui-mpc__edit ui-mpc__edit--new"
                  rows="1"
                  placeholder="Something the assistant should remember…"
                  dir="auto"
                  aria-label="New memory"
                  [attr.style]="newStyle()"
                  [value]="newText()"
                  (valueChange)="onNewInput($event)"
                  (keydown)="onNewKeydown($event)"
                ></textarea>
                <div class="ui-mpc__new-row">
                  <div
                    #cats
                    uiRadioGroup
                    class="ui-mpc__cats"
                    aria-label="Category of the new memory"
                    [attr.data-more]="catsMore() ? '' : null"
                    [value]="selectedCatValue()"
                    (valueChange)="setAddCategory($event)"
                  >
                    @for (group of catOptions(); track group) {
                      @let index = catOptions().indexOf(group);
                      <button
                        uiRadio
                        type="button"
                        [value]="catValue(group)"
                        class="ui-mpc__cat"
                        [attr.title]="group || 'Other'"
                      >
                        <span class="ui-mpc__cat-label" dir="auto">{{ group || "Other" }}</span>
                      </button>
                    }
                  </div>
                  <span class="ui-mpc__acts ui-mpc__acts--edit">
                    <button type="button" class="ui-mpc__text-btn" (click)="cancelNew()">
                      Cancel
                    </button>
                    <button
                      type="button"
                      class="ui-mpc__text-btn ui-mpc__text-btn--main"
                      [disabled]="newText().trim().length === 0"
                      (click)="saveNew()"
                    >
                      Save
                    </button>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="ui-mpc__foot">
          <span class="ui-mpc__caption" aria-live="polite">
            <span class="ui-mpc__swap">
              @if (outView()) {
                <span class="ui-mpc__swap-item" data-out="">
                  <ng-container *ngTemplateOutlet="caption; context: { $implicit: outView() }" />
                </span>
              }
              <span class="ui-mpc__swap-item">
                <ng-container *ngTemplateOutlet="caption; context: { $implicit: captionView() }" />
              </span>
            </span>
          </span>
          @if (forgotten()) {
            <button type="button" class="ui-mpc__action ui-mpc__action--undo" (click)="restore()">
              <svg viewBox="0 0 16 16" class="ui-mpc__glyph" aria-hidden="true">
                <path
                  d="M6.3 3.4 3.1 6.6l3.2 3.2M3.4 6.6h4.9a4.1 4.1 0 0 1 0 8.2H5.6"
                  fill-rule="evenodd"
                />
              </svg>
              Undo
            </button>
          } @else if (action()) {
            <button type="button" class="ui-mpc__action" (click)="runAction()">
              <span class="ui-mpc__action-label">{{ action()?.label }}</span>
              <svg viewBox="0 0 16 16" class="ui-mpc__glyph" aria-hidden="true">
                <path d="M3.5 8h9M9 4.5 12.5 8 9 11.5" fill-rule="evenodd" />
              </svg>
            </button>
          }
        </div>
      </div>
    </div>

    <ng-template #caption let-c>
      @switch (c.kind) {
        @case ("forgot") {
          <span class="ui-mpc__forgot">
            <span class="ui-mpc__flat">Forgot </span>
            <span class="ui-mpc__quote">“{{ c.quote }}”</span>
          </span>
        }
        @case ("editing") {
          Enter to save · Esc to cancel
        }
        @case ("adding") {
          Pick a category · Enter to save
        }
        @case ("hot") {
          @if (c.on) {
            <b>{{ c.category || "Other" }}</b>{{ " · "
            }}{{ c.paused ? "paused, not used in answers" : "used in answers" }}
          } @else {
            memory is off
          }
        }
        @case ("off") {
          Memory is off
        }
        @case ("count") {
          <b>{{ c.total }}</b> {{ c.total === 1 ? "memory" : "memories" }}
          @if ((c.pausedCount ?? 0) > 0) {
            <span>{{ " · " }}{{ c.pausedCount }} paused</span>
          }
        }
      }
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MemoryPanel {
  readonly memories = input.required<Memory[]>();
  readonly onChange = output<Memory[]>();
  readonly onAdd = output<Memory>();
  readonly onEdit = output<{ id: string; text: string }>();
  readonly onPause = output<{ id: string; paused: boolean }>();
  readonly onForget = output<string>();
  readonly onRestore = output<Memory>();
  readonly enabled = input<boolean>();
  readonly defaultEnabled = input(true);
  readonly onEnabledChange = output<boolean>();
  readonly categories = input<string[]>();
  readonly title = input("Memory");
  readonly maxHeight = input(360);
  readonly undoFor = input(5000);
  readonly addedSource = input("You added");
  readonly action = input<{ label: string; onClick: () => void }>();
  readonly className = input("");

  protected readonly titleId = `dz-mpc-${(nextPanelId += 1)}-title`;

  private readonly panel = viewChild<ElementRef<HTMLDivElement>>("panel");
  private readonly chips = viewChild<ElementRef<HTMLDivElement>>("chips");
  private readonly cats = viewChild<ElementRef<HTMLDivElement>>("cats");
  private readonly editRef = viewChild<ElementRef<HTMLTextAreaElement>>("editRef");
  private readonly newRef = viewChild<ElementRef<HTMLTextAreaElement>>("newRef");

  private readonly switchState = useChange<boolean>(
    () => this.enabled(),
    this.defaultEnabled(),
    (next) => this.onEnabledChange.emit(next),
  );
  protected readonly on = this.switchState.value;

  private readonly list = linkedSignal<Memory[]>(() =>
    this.memories().map((memory) => ({ ...memory })),
  );

  protected readonly groups = computed(() => {
    const groups = [...(this.categories() ?? [])];
    for (const memory of this.list()) {
      if (!groups.includes(memory.category)) groups.push(memory.category);
    }
    return groups;
  });
  protected readonly catOptions = computed(() => {
    const groups = this.groups();
    return groups.length > 0 ? groups : ["General"];
  });
  protected readonly chipGroups = computed(() => {
    const list = this.list();
    return this.groups().filter((group) => list.some((memory) => memory.category === group));
  });

  private readonly filterIndex = signal<number | null>(null);
  protected readonly active = computed(() => {
    const index = this.filterIndex();
    return index !== null && index < this.groups().length ? index : null;
  });

  private readonly editing = signal<string | null>(null);
  private readonly draft = signal("");
  private readonly adding = signal(false);
  private readonly newText = signal("");
  private readonly newHeight = signal(20);
  private readonly addCategory = signal("");
  private readonly query = signal("");
  protected readonly searching = signal(false);
  private readonly hot = signal<string | null>(null);
  private readonly leaving = signal<Memory | null>(null);
  protected readonly forgotten = signal<{ memory: Memory; index: number } | null>(null);
  protected readonly chipsMore = signal(false);
  protected readonly catsMore = signal(false);
  private readonly restoredId = signal<string | null>(null);

  private readonly leaveTimer: { id?: number } = {};
  private readonly undoWindow: { id?: number } = {};
  private readonly swapTimer: { id?: number } = {};
  private readonly destroyRef = inject(DestroyRef);

  protected readonly needle = computed(() => this.query().trim().toLowerCase());
  protected readonly visibleCount = computed(
    () =>
      this.list().filter(
        (memory) =>
          (this.active() === null || this.groups()[this.active()!] === memory.category) &&
          this.matches(memory) &&
          memory.id !== this.leaving()?.id &&
          memory.id !== this.forgotten()?.memory.id,
      ).length,
  );
  protected readonly hotMemory = computed(() => {
    const id = this.hot();
    return id === null ? null : (this.list().find((memory) => memory.id === id) ?? null);
  });
  protected readonly linkedCategory = computed(() => this.hotMemory()?.category ?? null);

  private readonly captionView = computed<CaptionView>(() => {
    const forgotten = this.forgotten();
    if (forgotten) {
      return { key: `f:${forgotten.memory.id}`, kind: "forgot", quote: forgotten.memory.text };
    }
    if (this.editing() !== null) return { key: "editing", kind: "editing" };
    if (this.adding()) return { key: "adding", kind: "adding" };
    const hot = this.hotMemory();
    if (hot) {
      return {
        key: `hot-${hot.id}-${hot.paused ? 1 : 0}-${this.on() ? 1 : 0}`,
        kind: "hot",
        category: hot.category,
        paused: hot.paused,
        on: this.on(),
      };
    }
    if (!this.on()) return { key: "off", kind: "off" };
    const total = this.list().length;
    const pausedCount = this.list().filter((memory) => memory.paused).length;
    return {
      key: `c:${total}-${pausedCount}`,
      kind: "count",
      total,
      pausedCount,
    };
  });
  protected readonly outView = signal<CaptionView | null>(null);
  private previousCaption: CaptionView | null = null;

  protected readonly emptyLine = computed(() => {
    const total = this.list().length;
    if (total === 0) return "Nothing remembered yet";
    if (this.needle() !== "") return `No memory mentions “${this.query().trim()}”`;
    return "No memories here";
  });

  constructor() {
    effect(() => {
      const view = this.captionView();
      if (this.previousCaption !== null && this.previousCaption.key !== view.key) {
        this.outView.set(this.previousCaption);
      }
      this.previousCaption = view;
    });
    effect((onCleanup) => {
      const out = this.outView();
      if (out === null) return;
      const timer = window.setTimeout(() => this.outView.set(null), SWAP_MS);
      onCleanup(() => window.clearTimeout(timer));
    });

    afterRenderEffect(() => {
      if (this.editing() === null) return;
      const field = this.editRef()?.nativeElement;
      if (!field) return;
      field.focus({ preventScroll: true });
      field.setSelectionRange(field.value.length, field.value.length);
    });
    afterRenderEffect(() => {
      if (this.adding()) this.newRef()?.nativeElement.focus({ preventScroll: true });
    });
    afterRenderEffect((onCleanup) => {
      const check = () => {
        const chips = this.chips()?.nativeElement;
        if (chips) this.chipsMore.set(chips.scrollWidth > chips.clientWidth + 1);
        const cats = this.cats()?.nativeElement;
        if (cats) this.catsMore.set(cats.scrollWidth > cats.clientWidth + 1);
      };
      check();
      const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(check);
      const mutations =
        typeof MutationObserver === "undefined" ? null : new MutationObserver(check);
      for (const node of [this.chips()?.nativeElement, this.cats()?.nativeElement]) {
        if (!node) continue;
        observer?.observe(node);
        mutations?.observe(node, {
          attributes: true,
          characterData: true,
          childList: true,
          subtree: true,
        });
      }
      onCleanup(() => {
        observer?.disconnect();
        mutations?.disconnect();
      });
    });
    afterRenderEffect(() => {
      const id = this.restoredId();
      if (id === null) return;
      this.restoredId.set(null);
      this.panel()
        ?.nativeElement.querySelector(`[data-memory="${escapeId(id)}"]`)
        ?.scrollIntoView({ block: "nearest" });
    });

    this.destroyRef.onDestroy(() => {
      window.clearTimeout(this.leaveTimer.id);
      window.clearTimeout(this.undoWindow.id);
      window.clearTimeout(this.swapTimer.id);
    });
  }

  protected rootClass(): string {
    return cn("ui-mpc", this.className());
  }

  protected rootStyle(): string {
    return cssText({ "--ui-mpc-max": `${this.maxHeight()}px` });
  }

  protected newStyle(): string {
    return cssText({ height: `${this.newHeight()}px` });
  }

  protected filterValue(): string {
    const active = this.active();
    return active === null ? "all" : String(active);
  }

  protected indexValue(group: string): string {
    return String(this.groups().indexOf(group));
  }

  protected selectedCatValue(): string {
    return String(Math.max(0, this.catOptions().indexOf(this.addCategory())));
  }

  protected catValue(group: string): string {
    return String(this.catOptions().indexOf(group));
  }

  protected countOf(group: string): number {
    return this.list().filter((memory) => memory.category === group).length;
  }

  protected memoriesOf(group: string): Memory[] {
    return this.list().filter((memory) => memory.category === group);
  }

  protected matches(memory: Memory): boolean {
    const needle = this.needle();
    return (
      needle === "" ||
      memory.text.toLowerCase().includes(needle) ||
      memory.category.toLowerCase().includes(needle)
    );
  }

  protected setOn(next: boolean): void {
    this.switchState.set(next);
  }

  protected setFilter(next: string | null): void {
    this.filterIndex.set(next === "all" || next === null ? null : Number(next));
  }

  protected setAddCategory(next: string | null): void {
    this.addCategory.set(this.catOptions()[Number(next)] ?? "");
  }

  protected openSearch(): void {
    this.searching.set(true);
    this.focusIn(".ui-mpc__input");
  }

  protected closeSearch(): void {
    this.searching.set(false);
    this.query.set("");
    this.focusIn(".ui-mpc__search-open");
  }

  protected onSearchKeydown(event: KeyboardEvent): void {
    if (event.key === "Escape") {
      event.stopPropagation();
      this.closeSearch();
    }
  }

  protected onPointerEnter(event: PointerEvent, id: string): void {
    if (event.pointerType === "mouse") this.hot.set(id);
  }

  protected onFocusOut(event: FocusEvent, id: string): void {
    const current = event.currentTarget as HTMLElement;
    if (!current.contains(event.relatedTarget as Node | null)) {
      this.hot.update((value) => (value === id ? null : value));
    }
  }

  protected beginEdit(memory: Memory): void {
    this.adding.set(false);
    this.editing.set(memory.id);
    this.draft.set(memory.text);
  }

  protected cancelEdit(): void {
    const closed = this.editing();
    this.editing.set(null);
    this.draft.set("");
    if (closed !== null) {
      this.focusIn(`[data-memory="${escapeId(closed)}"] [data-act="edit"]`);
    }
  }

  protected saveEdit(): void {
    const editing = this.editing();
    if (editing === null) return;
    const text = this.draft().trim().replace(/\s+/g, " ");
    const current = this.list().find((memory) => memory.id === editing);
    this.editing.set(null);
    this.draft.set("");
    if (!current || text.length === 0 || text === current.text) return;
    this.commit(
      this.list().map((memory) => (memory.id === current.id ? { ...memory, text } : memory)),
    );
    this.onEdit.emit({ id: current.id, text });
    this.focusIn(`[data-memory="${escapeId(current.id)}"] [data-act="edit"]`);
  }

  protected onEditKeydown(event: KeyboardEvent): void {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      this.saveEdit();
    } else if (event.key === "Escape") {
      event.preventDefault();
      this.cancelEdit();
    }
  }

  protected openAdd(): void {
    this.adding.set(true);
    this.editing.set(null);
    this.newText.set("");
    this.newHeight.set(20);
    this.addCategory.set(this.groups()[this.active() ?? 0] ?? this.catOptions()[0] ?? "General");
  }

  protected onNewInput(next: string): void {
    this.newText.set(next);
    const field = this.newRef()?.nativeElement;
    this.newHeight.set(Math.max(20, field?.scrollHeight ?? 0));
  }

  protected onNewKeydown(event: KeyboardEvent): void {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      this.saveNew();
    } else if (event.key === "Escape") {
      event.preventDefault();
      this.cancelNew();
    }
  }

  protected saveNew(): void {
    const text = this.newText().trim().replace(/\s+/g, " ");
    if (text.length === 0) return;
    const memory: Memory = {
      id: newMemoryId(this.list().length + 1),
      text,
      category: this.addCategory() || "General",
      source: this.addedSource(),
      date: today(),
    };
    this.commit([...this.list(), memory]);
    this.onAdd.emit(memory);
    const active = this.active();
    if (active !== null && this.groups()[active] !== memory.category) this.filterIndex.set(null);
    if (this.needle() !== "") this.query.set("");
    this.adding.set(false);
    this.newText.set("");
    this.newHeight.set(20);
    this.focusIn(".ui-mpc__add");
  }

  protected cancelNew(): void {
    this.adding.set(false);
    this.newText.set("");
    this.newHeight.set(20);
    this.focusIn(".ui-mpc__add");
  }

  protected pause(memory: Memory): void {
    this.commit(
      this.list().map((candidate) =>
        candidate.id === memory.id ? { ...candidate, paused: !memory.paused } : candidate,
      ),
    );
    this.onPause.emit({ id: memory.id, paused: !memory.paused });
  }

  protected forget(memory: Memory): void {
    if (this.leaving()?.id === memory.id) return;
    const index = this.list().findIndex((candidate) => candidate.id === memory.id);
    this.onForget.emit(memory.id);
    this.leaving.set(memory);
    window.clearTimeout(this.leaveTimer.id);
    window.clearTimeout(this.undoWindow.id);
    this.leaveTimer.id = window.setTimeout(() => {
      this.commit(this.list().filter((candidate) => candidate.id !== memory.id));
      this.leaving.set(null);
      this.forgotten.set({ memory, index });
      this.undoWindow.id = window.setTimeout(() => this.forgotten.set(null), this.undoFor());
    }, LEAVE_MS);
  }

  protected restore(): void {
    const forgotten = this.forgotten();
    if (!forgotten) return;
    const list = this.list();
    const next = list.some((memory) => memory.id === forgotten.memory.id)
      ? list
      : [...list.slice(0, forgotten.index), forgotten.memory, ...list.slice(forgotten.index)];
    this.commit(next);
    this.onRestore.emit(forgotten.memory);
    this.restoredId.set(forgotten.memory.id);
    const active = this.active();
    if (active !== null && this.groups()[active] !== forgotten.memory.category) {
      this.filterIndex.set(null);
    }
    window.clearTimeout(this.undoWindow.id);
    this.forgotten.set(null);
  }

  protected runAction(): void {
    this.action()?.onClick();
  }

  private commit(next: Memory[]): void {
    this.list.set(next);
    this.onChange.emit(next);
  }

  private focusIn(selector: string): void {
    window.requestAnimationFrame(() => {
      this.panel()
        ?.nativeElement.querySelector<HTMLElement>(selector)
        ?.focus({ preventScroll: true });
    });
  }
}
