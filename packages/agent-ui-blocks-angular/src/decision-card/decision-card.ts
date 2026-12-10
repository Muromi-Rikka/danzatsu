import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  TemplateRef,
  computed,
  effect,
  inject,
  Injector,
  afterNextRender,
  input,
  output,
  signal,
} from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { Input as UiInput } from "@ui-sdk/angular/input";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/decision-card/decision-card.css";

export type DecisionKind = "decision" | "pick" | "approval";

export interface DecisionOption {
  id: string;
  title: string;
  summary?: string;
  recommended?: boolean;
  preview?: TemplateRef<unknown>;
  blocks?: string[];
}

export interface DecisionFact {
  label: string;
  value: string;
}

export interface Decision {
  id: string;
  question: string;
  task?: string;
  kind?: DecisionKind;
  options?: DecisionOption[];
  facts?: DecisionFact[];
}

export type DecisionAnswer = { option: DecisionOption } | { text: string } | "approve" | "decline";

export interface DecisionCardLabels {
  attention: string;
  later: string;
  show: string;
  recommended: string;
  approve: string;
  decline: string;
  own: string;
  send?: string;
  answered: string;
  allDone: string;
  waiting: (count: number) => string;
  of: (index: number, count: number) => string;
}

export interface DecisionCardProps {
  decisions: Decision[];
  onDecide?: (id: string, answer: DecisionAnswer) => void;
  onLater?: (id: string) => void;
  defaultFolded?: boolean;
  reveal?: number;
  labels?: Partial<DecisionCardLabels>;
  className?: string;
}

export interface DecisionEvent {
  id: string;
  answer: DecisionAnswer;
}

const DEFAULT_LABELS: Required<DecisionCardLabels> = {
  attention: "Needs you",
  later: "Later",
  show: "Show",
  recommended: "Recommended",
  approve: "Approve",
  decline: "Decline",
  own: "Something else…",
  send: "Send",
  answered: "Answered",
  allDone: "Nothing else waits",
  waiting: (count) =>
    count === 1 ? "1 decision waiting" : `${count.toLocaleString("en-US")} decisions waiting`,
  of: (index, count) => `${index} of ${count}`,
};

interface Row {
  id: string;
  title: string;
  summary?: string;
  recommended?: boolean;
  preview?: TemplateRef<unknown>;
  blocks?: string[];
  answer: DecisionAnswer;
}

const rowsFor = (decision: Decision, labels: Required<DecisionCardLabels>): Row[] => {
  if (decision.kind === "approval") {
    return [
      { id: "approve", title: labels.approve, answer: "approve" },
      { id: "decline", title: labels.decline, answer: "decline" },
    ];
  }
  return (decision.options ?? []).slice(0, 5).map((option) => ({
    id: option.id,
    title: option.title,
    summary: option.summary,
    recommended: option.recommended,
    preview: option.preview,
    blocks: option.blocks,
    answer: { option },
  }));
};

const WIRE_WIDTH = 60;
const WIRE_HEIGHT = 40;
const WIRE_PAD = 4;
const WIRE_GAP = 2;
const WIRE_TONES = ["ink", "mid", "soft"] as const;

const HOST = ":where(:host) { display: contents; }";

@Component({
  selector: "dz-decision-card",
  imports: [NgTemplateOutlet, UiInput],
  styles: [HOST],
  template: `
    <div [attr.class]="rootClass()" [attr.data-mode]="mode()">
      <div class="ui-dcc__sr" role="status" aria-live="polite" aria-atomic="true">{{ live() }}</div>
      <div class="ui-dcc__wrap">
        <div class="ui-dcc__inner">
          @if (decision(); as decision) {
            @if (folded()) {
              <div class="ui-dcc__box ui-dcc__box--min">
                <div class="ui-dcc__head">
                  <span class="ui-dcc__badge">{{ text().attention }}</span>
                  <span class="ui-dcc__task ui-dcc__num">{{ text().waiting(open().length) }}</span>
                  <span class="ui-dcc__tools">
                    <button
                      #showButton
                      type="button"
                      class="ui-dcc__link ui-dcc__show"
                      (click)="show()"
                    >
                      {{ text().show }}
                    </button>
                  </span>
                </div>
              </div>
            } @else {
              <div
                class="ui-dcc__box"
                [attr.data-pulse]="pulse() > 0 ? 'true' : null"
                role="group"
                [attr.aria-labelledby]="questionId"
              >
                <div class="ui-dcc__head">
                  <span class="ui-dcc__badge">{{ text().attention }}</span>
                  @if (decision.task) {
                    <span class="ui-dcc__task" dir="auto">{{ decision.task }}</span>
                  }
                  <span class="ui-dcc__tools">
                    @if (open().length > 1) {
                      <span class="ui-dcc__pager">
                        <button
                          type="button"
                          class="ui-dcc__page"
                          data-step="prev"
                          aria-label="Previous decision"
                          (click)="page(-1)"
                        >
                          <svg
                            width="12"
                            height="12"
                            viewBox="0 0 24 24"
                            fill="none"
                            aria-hidden="true"
                          >
                            <path
                              d="M15 6C15 6 9 10.42 9 12C9 13.58 15 18 15 18"
                              stroke="currentColor"
                              stroke-linecap="round"
                              stroke-linejoin="round"
                              stroke-width="2"
                            ></path>
                          </svg>
                        </button>
                        <span
                          class="ui-dcc__num ui-dcc__count"
                          [attr.style]="
                            cssText({
                              minWidth: text().of(open().length, open().length).length + 'ch',
                            })
                          "
                          >{{ text().of(position() + 1, open().length) }}</span
                        >
                        <button
                          type="button"
                          class="ui-dcc__page"
                          data-step="next"
                          aria-label="Next decision"
                          (click)="page(1)"
                        >
                          <svg
                            width="12"
                            height="12"
                            viewBox="0 0 24 24"
                            fill="none"
                            aria-hidden="true"
                          >
                            <path
                              d="M9 6C9 6 15 10.42 15 12C15 13.58 9 18 9 18"
                              stroke="currentColor"
                              stroke-linecap="round"
                              stroke-linejoin="round"
                              stroke-width="2"
                            ></path>
                          </svg>
                        </button>
                      </span>
                    }
                    <button
                      type="button"
                      class="ui-dcc__link"
                      aria-keyshortcuts="Escape"
                      (click)="later()"
                    >
                      {{ text().later }}
                    </button>
                  </span>
                </div>

                <div class="ui-dcc__body">
                  <p [id]="questionId" class="ui-dcc__q" dir="auto">{{ decision.question }}</p>

                  @if (kind() === "approval" && decision.facts && decision.facts.length > 0) {
                    <dl class="ui-dcc__facts">
                      @for (fact of decision.facts; track fact.label) {
                        <div>
                          <dt>{{ fact.label }}</dt>
                          <dd>{{ fact.value }}</dd>
                        </div>
                      }
                    </dl>
                  }

                  @if (tiles()) {
                    <div
                      class="ui-dcc__tiles"
                      role="listbox"
                      [attr.aria-labelledby]="questionId"
                      aria-orientation="horizontal"
                      [attr.data-many]="options().length > 3 ? 'true' : null"
                      [attr.style]="cssText({ '--ui-dcc-cols': columns() })"
                    >
                      @for (row of options(); track row.id; let at = $index) {
                        <button
                          type="button"
                          role="option"
                          class="ui-dcc__tile"
                          [attr.data-row]="at"
                          [attr.aria-selected]="cursor() === at"
                          [attr.aria-keyshortcuts]="at + 1"
                          [attr.tabindex]="cursor() === at ? 0 : -1"
                          (focus)="cursor.set(at)"
                          (click)="answer(row)"
                        >
                          <span class="ui-dcc__frame">
                            @if (row.preview; as preview) {
                              <ng-container *ngTemplateOutlet="preview" />
                            } @else if (row.blocks && row.blocks.length > 0) {
                              <svg
                                class="ui-dcc__wire"
                                viewBox="0 0 60 40"
                                preserveAspectRatio="none"
                                fill="none"
                                aria-hidden="true"
                              >
                                <rect
                                  class="ui-dcc__wire-page"
                                  x="0.5"
                                  y="0.5"
                                  width="59"
                                  height="39"
                                  rx="3"
                                ></rect>
                                @for (bar of wireFor(row.blocks!); track bar.key) {
                                  <rect
                                    [attr.data-tone]="bar.tone"
                                    x="4"
                                    [attr.y]="bar.y"
                                    [attr.width]="bar.width"
                                    [attr.height]="bar.height"
                                    rx="1.5"
                                  ></rect>
                                }
                              </svg>
                            }
                          </span>
                          <span class="ui-dcc__row">
                            <span class="ui-dcc__key ui-dcc__num" aria-hidden="true">{{
                              at + 1
                            }}</span>
                            <span class="ui-dcc__text">
                              <span class="ui-dcc__title" dir="auto">{{ row.title }}</span>
                              @if (row.summary) {
                                <span class="ui-dcc__summary" dir="auto">{{ row.summary }}</span>
                              }
                            </span>
                            @if (row.recommended) {
                              <span class="ui-dcc__tag ui-dcc__tag--row">{{
                                text().recommended
                              }}</span>
                            }
                          </span>
                          @if (row.recommended) {
                            <span class="ui-dcc__tag ui-dcc__tag--tile">{{
                              text().recommended
                            }}</span>
                          }
                        </button>
                      }
                    </div>
                  } @else {
                    <div
                      class="ui-dcc__rows"
                      role="listbox"
                      [attr.aria-labelledby]="questionId"
                      aria-orientation="vertical"
                    >
                      @for (row of options(); track row.id; let at = $index) {
                        <button
                          type="button"
                          role="option"
                          class="ui-dcc__opt"
                          [attr.data-row]="at"
                          [attr.aria-selected]="cursor() === at"
                          [attr.aria-keyshortcuts]="at + 1"
                          [attr.tabindex]="cursor() === at ? 0 : -1"
                          (focus)="cursor.set(at)"
                          (click)="answer(row)"
                        >
                          <span class="ui-dcc__row">
                            <span class="ui-dcc__key ui-dcc__num" aria-hidden="true">{{
                              at + 1
                            }}</span>
                            <span class="ui-dcc__text">
                              <span class="ui-dcc__title" dir="auto">{{ row.title }}</span>
                              @if (row.summary) {
                                <span class="ui-dcc__summary" dir="auto">{{ row.summary }}</span>
                              }
                            </span>
                            @if (row.recommended) {
                              <span class="ui-dcc__tag ui-dcc__tag--row">{{
                                text().recommended
                              }}</span>
                            }
                          </span>
                        </button>
                      }
                    </div>
                  }

                  <div class="ui-dcc__own">
                    <span class="ui-dcc__key ui-dcc__num" aria-hidden="true">{{ ownKey() }}</span>
                    <input
                      #ownField
                      uiInput
                      class="ui-dcc__input"
                      [attr.placeholder]="text().own"
                      [attr.aria-label]="ownLabel()"
                      [attr.aria-keyshortcuts]="ownKey()"
                      dir="auto"
                      [value]="own()"
                      (valueChange)="setOwn($event)"
                      (keydown)="ownKeyDown($event)"
                    />
                    <button
                      type="button"
                      class="ui-dcc__send"
                      [attr.aria-label]="text().send"
                      [attr.title]="text().send"
                      [attr.aria-disabled]="!ready()"
                      [attr.tabindex]="ready() ? 0 : -1"
                      [attr.data-shown]="ready() ? 'true' : null"
                      (click)="send()"
                    >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M12 5.5V19"
                          stroke="currentColor"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          stroke-width="2.2"
                        ></path>
                        <path
                          d="M18 11C18 11 13.58 5 12 5C10.42 5 6 11 6 11"
                          stroke="currentColor"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          stroke-width="2.2"
                        ></path>
                      </svg>
                    </button>
                  </div>
                </div>
              </div>
            }
          }
        </div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DecisionCard {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly uid = nextDecisionId++;
  protected readonly questionId = `dz-dcc-${this.uid}-q`;

  readonly decisions = input.required<Decision[]>();
  readonly onDecide = output<DecisionEvent>();
  readonly onLater = output<string>();
  readonly defaultFolded = input(false);
  readonly reveal = input<number>();
  readonly labels = input<Partial<DecisionCardLabels>>({});
  readonly className = input("");

  private readonly foldedState = useChange<boolean>(
    () => undefined,
    () => this.defaultFolded(),
  );

  protected readonly folded = this.foldedState.value;
  protected readonly answered = signal<string[]>([]);
  protected readonly index = signal(0);
  protected readonly cursor = signal(0);
  protected readonly own = signal("");
  protected readonly pulse = signal(0);
  protected readonly live = signal("");
  private readonly pending = signal<"row" | "show" | null>(null);

  protected readonly rootClass = computed(() => cn("ui-dcc", this.className()));

  protected readonly text = computed<Required<DecisionCardLabels>>(() => ({
    ...DEFAULT_LABELS,
    ...this.labels(),
  }));

  protected readonly open = computed(() =>
    this.decisions().filter((decision) => !this.answered().includes(decision.id)),
  );

  protected readonly position = computed(() =>
    Math.min(this.index(), Math.max(0, this.open().length - 1)),
  );

  protected readonly decision = computed<Decision | undefined>(() => this.open()[this.position()]);

  protected readonly kind = computed<DecisionKind>(() => this.decision()?.kind ?? "decision");

  protected readonly options = computed(() => {
    const decision = this.decision();
    return decision ? rowsFor(decision, this.text()) : [];
  });

  protected readonly lastRow = computed(() => this.options().length - 1);
  protected readonly ownKey = computed(() => this.options().length + 1);
  protected readonly ready = computed(() => this.own().trim().length > 0);
  protected readonly tiles = computed(() => this.kind() === "pick");
  protected readonly columns = computed(() => Math.max(3, this.options().length));
  protected readonly mode = computed(() => {
    if (this.open().length === 0) return "none";
    return this.folded() ? "min" : "full";
  });
  protected readonly ownLabel = computed(
    () => `${this.text().own.replace(/…$/, "")}: ${this.decision()?.question ?? ""}`,
  );

  protected cssText = cssText;

  constructor() {
    effect((onCleanup) => {
      const listen = (event: KeyboardEvent) => {
        if (event.defaultPrevented) return;
        this.onKey(event);
      };
      document.addEventListener("keydown", listen);
      onCleanup(() => document.removeEventListener("keydown", listen));
    });

    effect((onCleanup) => {
      if (this.pulse() === 0) return;
      const timer = window.setTimeout(() => this.pulse.set(0), 620);
      onCleanup(() => window.clearTimeout(timer));
    });

    effect((onCleanup) => {
      const reveal = this.reveal();
      if (reveal === undefined) return;
      const frame = requestAnimationFrame(() => {
        this.foldedState.set(false);
        this.pulse.update((count) => count + 1);
        this.pending.set("row");
      });
      onCleanup(() => cancelAnimationFrame(frame));
    });

    effect(() => {
      const target = this.pending();
      if (!target) return;
      this.pending.set(null);
      afterNextRender(
        () => {
          if (target === "show") {
            this.host.nativeElement.querySelector<HTMLElement>(".ui-dcc__show")?.focus();
          } else {
            this.focusRow(this.cursor());
          }
        },
        { injector: this.injector },
      );
    });
  }

  protected wireFor(blocks: string[]): {
    key: string;
    tone: string;
    width: number;
    height: number;
    y: number;
  }[] {
    const count = Math.max(1, blocks.length);
    const inner = WIRE_HEIGHT - WIRE_PAD * 2;
    const barHeight = Math.min(7, Math.max(2, (inner - WIRE_GAP * (count - 1)) / count));
    const step = count > 1 ? (inner - barHeight) / (count - 1) : 0;
    return Array.from({ length: count }, (_, position) => ({
      key: `${position}:${blocks[position] ?? "block"}`,
      tone: WIRE_TONES[Math.min(position, WIRE_TONES.length - 1)]!,
      width: (WIRE_WIDTH - WIRE_PAD * 2) * (position === 0 ? 1 : position % 2 === 1 ? 0.72 : 0.88),
      y: WIRE_PAD + position * step,
      height: barHeight,
    }));
  }

  protected setOwn(next: string): void {
    this.own.set(next);
    this.cursor.set(-1);
  }

  protected ownKeyDown(event: KeyboardEvent): void {
    if (event.key === "Enter") {
      event.preventDefault();
      this.send();
    }
  }

  protected focusRow(next: number): void {
    const rows = this.host.nativeElement.querySelectorAll<HTMLElement>(
      ".ui-dcc__tile, .ui-dcc__opt",
    );
    rows[next]?.focus();
  }

  private focusField(): void {
    this.host.nativeElement.querySelector<HTMLInputElement>(".ui-dcc__input")?.focus();
  }

  protected moveTo(next: number): void {
    this.cursor.set(next);
    this.focusRow(next);
  }

  protected answer(row: Row): void {
    const decision = this.decision();
    if (!decision) return;
    const remaining = this.open().filter((candidate) => candidate.id !== decision.id).length;
    const position = this.position();
    this.answered.update((previous) => [...previous, decision.id]);
    this.own.set("");
    this.cursor.set(0);
    this.pending.set(remaining > 0 ? "row" : null);
    this.live.set(
      `${this.text().answered}: ${row.title}. ${
        remaining > 0 ? this.text().waiting(remaining) : this.text().allDone
      }`,
    );
    this.onDecide.emit({ id: decision.id, answer: row.answer });
    if (remaining > 0) this.index.set(Math.max(0, Math.min(position, remaining - 1)));
  }

  protected later(): void {
    const decision = this.decision();
    if (this.folded() || !decision) return;
    this.foldedState.set(true);
    this.pending.set("show");
    this.live.set(`${this.text().later} – ${this.text().waiting(this.open().length)}`);
    this.onLater.emit(decision.id);
  }

  protected show(): void {
    this.foldedState.set(false);
    this.cursor.set(0);
    this.live.set(`${this.decision()?.question ?? ""}. ${this.text().waiting(this.open().length)}`);
    this.pending.set("row");
  }

  protected page(step: number): void {
    if (this.open().length < 2) return;
    this.cursor.set(0);
    this.own.set("");
    this.index.update((current) => (current + step + this.open().length) % this.open().length);
  }

  protected send(): void {
    const decision = this.decision();
    if (!decision || !this.ready()) return;
    this.answer({ id: "own", title: this.own().trim(), answer: { text: this.own().trim() } });
  }

  private onKey(event: KeyboardEvent): void {
    const decision = this.decision();
    if (event.key === "Escape") {
      if (!decision || this.folded()) return;
      event.preventDefault();
      this.later();
      return;
    }
    if (!decision || this.folded()) return;

    const options = this.options();
    const inField = event.target instanceof HTMLElement && event.target.closest(".ui-dcc__input");
    if (inField) {
      if (event.key === "ArrowUp" && this.own().length === 0 && options.length > 0) {
        event.preventDefault();
        this.moveTo(this.lastRow());
      }
      return;
    }

    if (/^[0-9]$/.test(event.key)) {
      const digit = Number(event.key);
      if (digit >= 1 && digit <= options.length) {
        event.preventDefault();
        const row = options[digit - 1];
        if (row) this.answer(row);
        return;
      }
      if (digit === this.ownKey()) {
        event.preventDefault();
        this.cursor.set(-1);
        this.focusField();
      }
      return;
    }

    if (event.key === "Home" || event.key === "End") {
      if (options.length === 0) return;
      event.preventDefault();
      this.moveTo(event.key === "Home" ? 0 : this.lastRow());
      return;
    }

    const across = this.kind() === "pick";
    const horizontal = event.key === "ArrowLeft" || event.key === "ArrowRight";
    const vertical = event.key === "ArrowUp" || event.key === "ArrowDown";
    const forward = event.key === "ArrowDown" || event.key === "ArrowRight";
    if ((across && horizontal) || (!across && vertical)) {
      if (options.length === 0) return;
      event.preventDefault();
      const leaving = !across && forward && this.cursor() >= this.lastRow();
      if (leaving) {
        this.cursor.set(-1);
        this.focusField();
        return;
      }
      this.moveTo(
        forward ? Math.min(this.lastRow(), this.cursor() + 1) : Math.max(0, this.cursor() - 1),
      );
      return;
    }

    if (event.key === "Enter" || event.key === " ") {
      if (options.length === 0) return;
      event.preventDefault();
      const row = options[this.cursor()] ?? options[0];
      if (row) this.answer(row);
    }
  }
}

let nextDecisionId = 0;
