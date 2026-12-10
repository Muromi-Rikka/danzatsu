import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  TemplateRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatClock } from "@danzatsu/agent-ui-core/lib/scale";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-sequence/agent-sequence.css";

export type SeqKind = "person" | "agent" | "tool";
export type SeqMessageKind = "call" | "reply";
export type SeqStatus = "failed" | "waiting";

export interface SeqParticipant {
  id: string;
  name: string;
  kind?: SeqKind;
  logo?: TemplateRef<unknown> | null;
  color?: string;
  model?: string;
  description?: string;
}

export interface SeqMessage {
  id: string;
  from: string;
  to: string;
  label?: string;
  at?: number;
  kind?: SeqMessageKind;
  replyTo?: string;
  status?: SeqStatus;
  frame?: string;
  detail?: string;
}

export interface AgentSequenceProps {
  participants: SeqParticipant[];
  messages: SeqMessage[];
  title?: string;
  running?: boolean;
  times?: boolean;
  onSelect?: (message: SeqMessage | null) => void;
  renderTime?: (ms: number) => string;
  className?: string;
}

const ROW = 44;
const ROW_SELF = 52;
const MIN_BODY = 68;
const HOUR = 60 * 60 * 1000;

const PALETTE = [
  "rgba(166, 81, 240, 0.85)",
  "rgba(20, 179, 240, 0.85)",
  "rgba(224, 138, 0, 0.85)",
  "rgba(236, 72, 153, 0.85)",
  "rgba(20, 184, 166, 0.85)",
];

const defaultRenderTime = (ms: number): string => {
  const seconds = Math.max(0, Math.round((Number.isFinite(ms) ? ms : 0) / 1000));
  return seconds >= 3600
    ? `${Math.floor(seconds / 3600)}:${String(Math.floor((seconds % 3600) / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`
    : formatClock(seconds);
};

const fnv1a = (value: string): number => {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
};

const bitsOf = (id: string): boolean[] => {
  const hash = fnv1a(id);
  const bits = Array.from({ length: 9 }, (_, index) => ((hash >>> index) & 1) === 1);
  if (bits.every((bit) => !bit)) bits[4] = true;
  return bits;
};

const isTime = (value: number | undefined): value is number =>
  typeof value === "number" && Number.isFinite(value);

interface Row {
  message: SeqMessage;
  index: number;
  from: number;
  to: number;
  start: number;
  end: number;
  self: boolean;
  color: string;
  top: number;
  height: number;
}

interface Bar {
  id: string;
  column: number;
  top: number;
  height: number;
  open: boolean;
  color: string;
}

interface FrameGroup {
  frame: string;
  first: Row;
  last: Row;
}

interface OpenCard {
  kind: "message" | "participant";
  id: string;
}

@Component({
  selector: "dz-agent-sequence",
  imports: [NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <section
      [attr.class]="rootClass()"
      [attr.aria-label]="heading()"
      [attr.data-hours]="hours() ? '' : null"
      [attr.style]="rootStyle()"
    >
      <div class="ui-asqc__bar">
        <p class="ui-asqc__title" dir="auto" [attr.title]="heading()">{{ heading() }}</p>
        <p class="ui-asqc__sum">
          @if (working().size > 0) {
            <span class="ui-asqc__sum-run">{{ working().size }} working</span>
          }
          @if (failed() > 0) {
            <span class="ui-asqc__sum-fail">{{ failed() }} failed</span>
          }
          <span>{{ clean().length }} messages</span>
          @if (clean().length > 0) {
            <span>{{ timeText(lastAt()) }}</span>
          }
        </p>
      </div>

      <div
        #scroller
        class="ui-asqc__scroll"
        [attr.data-more-start]="edges().start ? '' : null"
        [attr.data-more-end]="edges().end ? '' : null"
        (scroll)="measureEdges()"
      >
        <div class="ui-asqc__canvas">
          <div class="ui-asqc__heads">
            @for (participant of known(); track participant.id; let index = $index) {
              <button
                type="button"
                class="ui-asqc__head-chip"
                [attr.data-kind]="participant.kind ?? 'agent'"
                [attr.data-open]="isParticipantOpen(participant.id) ? '' : null"
                aria-haspopup="dialog"
                [attr.aria-expanded]="isParticipantOpen(participant.id)"
                [attr.title]="participant.name"
                [attr.style]="chipStyle(index, colorOf(participant.id))"
                (click)="toggleParticipant(participant.id)"
              >
                @if (participant.logo) {
                  <span class="ui-asqc__logo">
                    <ng-container *ngTemplateOutlet="participant.logo" />
                  </span>
                } @else {
                  <span
                    class="ui-asqc__mark"
                    [attr.data-person]="(participant.kind ?? 'agent') === 'person' ? '' : null"
                    [attr.data-busy]="isBusy(participant) ? '' : null"
                  >
                    @for (on of bitsOf(participant.id); track $index) {
                      <i [attr.data-on]="on ? '' : null" [attr.style]="bitStyle($index)"></i>
                    }
                  </span>
                }
                <span class="ui-asqc__name" dir="auto">{{ participant.name }}</span>
              </button>
            }
          </div>

          <div class="ui-asqc__body" [attr.style]="bodyStyle()">
            @for (participant of known(); track participant.id; let index = $index) {
              <i class="ui-asqc__life" aria-hidden="true" [attr.style]="lifeStyle(index)"></i>
            }

            @for (group of frames(); track group.first.message.id) {
              <div class="ui-asqc__frame" aria-hidden="true" [attr.style]="frameStyle(group)">
                <b>{{ group.frame }}</b>
              </div>
            }

            @for (bar of bars(); track bar.id) {
              <i
                class="ui-asqc__busy"
                aria-hidden="true"
                [attr.data-open]="bar.open ? '' : null"
                [attr.data-fresh]="fresh().has(bar.id) ? '' : null"
                [attr.style]="barStyle(bar)"
              ></i>
            }

            <ol #list class="ui-asqc__list" aria-label="Messages" (keydown)="onListKey($event)">
              @for (row of rows(); track row.message.id) {
                <li
                  class="ui-asqc__msg"
                  [attr.data-seq-message]="row.message.id"
                  [attr.data-kind]="row.message.kind ?? 'call'"
                  [attr.data-reply]="(row.message.kind ?? 'call') === 'reply' ? '' : null"
                  [attr.data-self]="row.self ? '' : null"
                  [attr.data-state]="row.message.status"
                  [attr.data-open]="isMessageOpen(row.message.id) ? '' : null"
                  [attr.data-dim]="isMessageDim(row.message.id) ? '' : null"
                  [attr.aria-label]="messageName(row)"
                  [attr.tabindex]="row.index === focusRow() ? 0 : -1"
                  [attr.style]="rowStyle(row)"
                  (click)="toggleMessage(row)"
                  (keydown)="onRowKey($event, row)"
                  (focus)="focusRow.set(row.index)"
                >
                  @if (gutter()) {
                    <span class="ui-asqc__time">{{ timeText(row.message.at) }}</span>
                  }

                  @if (row.self) {
                    <svg
                      class="ui-asqc__loop"
                      aria-hidden="true"
                      width="22"
                      height="34"
                      viewBox="0 0 22 34"
                      fill="none"
                      [attr.style]="loopStyle(row)"
                    >
                      <path
                        [attr.d]="
                          row.from >= count() - 1
                            ? 'M22 2H6Q0 2 0 10V24Q0 32 6 32H20'
                            : 'M0 2H16Q22 2 22 10V24Q22 32 16 32H2'
                        "
                      />
                      <path
                        class="ui-asqc__loop-head"
                        [attr.d]="row.from >= count() - 1 ? 'M22 2 16 -2 16 6Z' : 'M0 2 6 -2 6 6Z'"
                      />
                    </svg>
                    <div
                      class="ui-asqc__label ui-asqc__label--self"
                      [attr.data-left]="row.from >= count() - 1 ? '' : null"
                      [attr.style]="selfLabelStyle(row)"
                    >
                      <span class="ui-asqc__tag" [attr.title]="row.message.label ?? null">{{
                        row.message.label ?? ""
                      }}</span>
                    </div>
                  } @else {
                    <div
                      class="ui-asqc__arrow"
                      [attr.data-left]="row.to < row.from ? '' : null"
                      aria-hidden="true"
                      [attr.style]="arrowStyle(row)"
                    >
                      <i class="ui-asqc__line"></i>
                      @if (row.message.status === "failed") {
                        <svg
                          class="ui-asqc__head"
                          data-cross=""
                          width="8"
                          height="8"
                          viewBox="0 0 8 8"
                          aria-hidden="true"
                        >
                          <path d="M1 1 7 7M7 1 1 7" />
                        </svg>
                      } @else {
                        <svg
                          class="ui-asqc__head"
                          width="8"
                          height="10"
                          viewBox="0 0 8 10"
                          aria-hidden="true"
                        >
                          <path d="M0 0 8 5 0 10Z" fill="currentColor" />
                        </svg>
                      }
                      <i class="ui-asqc__tip"></i>
                    </div>
                    <div class="ui-asqc__label" [attr.style]="labelStyle(row)">
                      <span class="ui-asqc__tag" [attr.title]="row.message.label ?? null">{{
                        row.message.label ?? ""
                      }}</span>
                    </div>
                  }
                </li>
              }
            </ol>

            @if (rows().length === 0) {
              <p class="ui-asqc__empty">No messages yet</p>
            }
          </div>
        </div>
      </div>

      <span class="ui-asqc__sr" aria-live="polite">{{ announce() }}</span>

      <div
        #card
        class="ui-asqc__card"
        popover="manual"
        role="dialog"
        [attr.aria-label]="cardLabel()"
        [attr.style]="cardStyle()"
      >
        @if (openParticipant(); as participant) {
          <div class="ui-asqc__card-msg">
            <div class="ui-asqc__card-top">
              <span class="ui-asqc__card-name">{{ participant.name }}</span>
              <button
                type="button"
                class="ui-asqc__card-close"
                aria-label="Close"
                (click)="card.set(null)"
              >
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                  <path
                    d="M1 1 9 9M9 1 1 9"
                    stroke="currentColor"
                    strokeWidth="1.25"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>
            <div class="ui-asqc__card-tags">
              <span class="ui-asqc__chip">{{ participant.kind ?? "agent" }}</span>
              @if (participant.model) {
                <span class="ui-asqc__chip">{{ participant.model }}</span>
              }
            </div>
            @if (participant.description) {
              <p class="ui-asqc__card-text">{{ participant.description }}</p>
            }
            @if (working().has(participant.id)) {
              <div class="ui-asqc__card-meta">
                <span>Working now</span>
              </div>
            }
          </div>
        } @else if (openRow(); as row) {
          <div class="ui-asqc__card-msg">
            <div class="ui-asqc__card-top">
              <span class="ui-asqc__card-route">
                <span class="ui-asqc__card-who">{{ known()[row.from]?.name }}</span>
                <span class="ui-asqc__card-to" aria-hidden="true">→</span>
                <span class="ui-asqc__card-who">{{ known()[row.to]?.name }}</span>
              </span>
              <button
                type="button"
                class="ui-asqc__card-close"
                aria-label="Close"
                (click)="card.set(null)"
              >
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                  <path
                    d="M1 1 9 9M9 1 1 9"
                    stroke="currentColor"
                    strokeWidth="1.25"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>
            @if (row.message.label) {
              <p class="ui-asqc__card-label">{{ row.message.label }}</p>
            }
            @if (row.message.detail) {
              <pre class="ui-asqc__card-detail">{{ row.message.detail }}</pre>
            }
            <div class="ui-asqc__card-tags">
              <span class="ui-asqc__chip" data-tone="msg">{{ row.message.kind ?? "call" }}</span>
              @if (row.message.frame) {
                <span class="ui-asqc__chip" data-tone="frame">{{ row.message.frame }}</span>
              }
              @if (row.message.status === "failed") {
                <span class="ui-asqc__chip" data-tone="fail">Failed</span>
              }
              @if (row.message.status === "waiting") {
                <span class="ui-asqc__chip" data-tone="wait">Waiting</span>
              }
              @if (running() && isBarOpen(row.message.id)) {
                <span class="ui-asqc__chip" data-tone="run">Running</span>
              }
            </div>
            <div class="ui-asqc__card-meta">
              @if (isTime(row.message.at)) {
                <span>{{ timeText(row.message.at) }}</span>
              }
              @if (replies().has(row.message.id) && isTime(row.message.at)) {
                <span>{{ timeText(replyDelay(row.message)) }}</span>
              }
            </div>
            <dl class="ui-asqc__card-stats">
              <div>
                <dt>Messages</dt>
                <dd>{{ clean().length }}</dd>
              </div>
              <div>
                <dt>Run</dt>
                <dd>{{ timeText(lastAt()) }}</dd>
              </div>
            </dl>
          </div>
        } @else {
          <p class="ui-asqc__card-text">Nothing selected.</p>
        }
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgentSequence {
  readonly participants = input<SeqParticipant[]>([]);
  readonly messages = input<SeqMessage[]>([]);
  readonly title = input<string>();
  readonly running = input(true);
  readonly times = input<boolean>();
  readonly renderTime = input<(ms: number) => string>(defaultRenderTime);
  readonly className = input("");
  readonly onSelect = output<SeqMessage | null>();

  protected readonly card = signal<OpenCard | null>(null);
  protected readonly focusRow = signal(0);
  protected readonly drawn = signal<string[]>([]);
  protected readonly edges = signal({ start: false, end: false });
  protected readonly announce = signal("");

  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly scroller = viewChild<ElementRef<HTMLDivElement>>("scroller");
  private readonly list = viewChild<ElementRef<HTMLOListElement>>("list");
  private readonly cardEl = viewChild<ElementRef<HTMLDivElement>>("card");

  protected readonly known = computed(() => {
    const seen = new Map<string, SeqParticipant>();
    for (const participant of this.participants())
      if (!seen.has(participant.id)) seen.set(participant.id, participant);
    return [...seen.values()];
  });

  protected readonly columns = computed(
    () => new Map(this.known().map((participant, index) => [participant.id, index])),
  );

  protected readonly colors = computed(() => {
    const map = new Map<string, string>();
    let agents = 0;
    for (const participant of this.known()) {
      if (participant.color) map.set(participant.id, participant.color);
      else if ((participant.kind ?? "agent") === "person")
        map.set(participant.id, "var(--ui-asqc-person)");
      else if ((participant.kind ?? "agent") === "tool")
        map.set(participant.id, "var(--ui-asqc-tool)");
      else if (agents === 0) {
        map.set(participant.id, "var(--ui-asqc-blue)");
        agents += 1;
      } else {
        map.set(participant.id, PALETTE[(agents - 1) % PALETTE.length]!);
        agents += 1;
      }
    }
    return map;
  });

  protected readonly clean = computed(() => {
    const columns = this.columns();
    return this.messages().filter(
      (message) => columns.has(message.from) && columns.has(message.to),
    );
  });

  protected readonly replies = computed(() => {
    const map = new Map<string, SeqMessage>();
    for (const message of this.clean()) if (message.replyTo) map.set(message.replyTo, message);
    return map;
  });

  protected readonly count = computed(() => Math.max(1, this.known().length));

  protected readonly rows = computed(() => {
    const built: Row[] = [];
    let top = 0;
    this.clean().forEach((message, index) => {
      const from = this.columns().get(message.from) ?? 0;
      const to = this.columns().get(message.to) ?? 0;
      const self = from === to;
      const height = self ? ROW_SELF : ROW;
      built.push({
        message,
        index,
        from,
        to,
        start: Math.min(from, to),
        end: Math.max(from, to),
        self,
        color: this.colorOf(message.from),
        top,
        height,
      });
      top += height;
    });
    return built;
  });

  protected readonly bodyHeight = computed(() =>
    Math.max(
      MIN_BODY,
      this.rows().reduce((sum, row) => sum + row.height, 0),
    ),
  );

  protected readonly gutter = computed(() => {
    const times = this.times();
    const clean = this.clean();
    const hasAt = clean.some((message) => isTime(message.at));
    return times === false ? 0 : times === true ? 1 : clean.length === 0 || hasAt ? 1 : 0;
  });

  protected readonly hours = computed(() =>
    this.clean().some((message) => isTime(message.at) && message.at >= HOUR),
  );

  protected readonly lastAt = computed(() =>
    this.clean().reduce(
      (max, message) => (isTime(message.at) ? Math.max(max, message.at) : max),
      0,
    ),
  );

  protected readonly failed = computed(
    () => this.clean().filter((message) => message.status === "failed").length,
  );

  protected readonly working = computed(() => {
    const set = new Set<string>();
    for (const row of this.rows()) {
      if ((row.message.kind ?? "call") !== "call") continue;
      if (row.self) continue;
      if (this.replies().has(row.message.id)) continue;
      if (!this.running()) continue;
      set.add(row.message.to);
    }
    return set;
  });

  protected readonly bars = computed<Bar[]>(() => {
    const list: Bar[] = [];
    const bodyHeight = this.bodyHeight();
    const rows = this.rows();
    for (const row of rows) {
      if ((row.message.kind ?? "call") !== "call") continue;
      if (row.self) continue;
      const reply = this.replies().get(row.message.id);
      const replyRow = reply
        ? rows.find((candidate) => candidate.message.id === reply.id)
        : undefined;
      const start = row.top + 26;
      const end = replyRow ? replyRow.top + 26 : bodyHeight - 6;
      list.push({
        id: row.message.id,
        column: row.to,
        top: start,
        height: Math.max(8, end - start),
        open: !replyRow && this.running(),
        color: this.colorOf(row.message.to),
      });
    }
    return list;
  });

  protected readonly frames = computed<FrameGroup[]>(() => {
    const groups: FrameGroup[] = [];
    for (const row of this.rows()) {
      const frame = row.message.frame;
      if (!frame) continue;
      const last = groups.at(-1);
      if (last && last.frame === frame && last.last.index === row.index - 1) last.last = row;
      else groups.push({ frame, first: row, last: row });
    }
    return groups;
  });

  protected readonly fresh = computed(() => {
    const drawn = new Set(this.drawn());
    return new Set(
      this.clean()
        .filter((message) => !drawn.has(message.id))
        .map((message) => message.id),
    );
  });

  protected readonly heading = computed(() => this.title() ?? "Sequence");

  protected readonly openRow = computed(() =>
    this.card()?.kind === "message"
      ? (this.rows().find((row) => row.message.id === this.card()!.id) ?? null)
      : null,
  );

  protected readonly openParticipant = computed(() =>
    this.card()?.kind === "participant"
      ? (this.known().find((entry) => entry.id === this.card()!.id) ?? null)
      : null,
  );

  protected readonly cardLabel = computed(() => {
    const participant = this.openParticipant();
    if (participant) return participant.name;
    const row = this.openRow();
    return row ? this.messageName(row) : "Details";
  });

  protected readonly rootClass = computed(() => cn("ui-asqc", this.className()));

  protected readonly rootStyle = computed(() =>
    cssText({
      "--ui-asqc-n": this.count(),
      "--ui-asqc-gw": this.gutter(),
    }),
  );

  protected readonly bodyStyle = computed(() => cssText({ height: `${this.bodyHeight()}px` }));

  protected readonly cardStyle = computed(() => {
    const row = this.openRow();
    return row ? cssText({ "--ui-asqc-c": row.color }) : null;
  });

  constructor() {
    effect((onCleanup) => {
      if (this.fresh().size === 0) return;
      const ids = this.clean().map((message) => message.id);
      const timer = setTimeout(() => this.drawn.set(ids), 1160);
      onCleanup(() => clearTimeout(timer));
    });

    effect(() => {
      const last = this.clean().at(-1);
      if (!last) return;
      const from = this.known()[this.columns().get(last.from) ?? 0]?.name ?? last.from;
      const to = this.known()[this.columns().get(last.to) ?? 0]?.name ?? last.to;
      this.announce.set(`${from} to ${to}: ${last.label ?? ""}`);
    });

    effect((onCleanup) => {
      this.measureEdges();
      const scroller = this.scroller()?.nativeElement;
      if (!scroller || typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(() => this.measureEdges());
      observer.observe(scroller);
      onCleanup(() => observer.disconnect());
    });

    effect((onCleanup) => {
      const card = this.card();
      const element = this.cardEl()?.nativeElement;
      if (!card || !element) return;
      const anchor = this.anchorOf(card);
      if (!anchor) return;
      this.place(card);
      try {
        element.showPopover?.();
      } catch {
        /* jsdom or an already-open popover */
      }
      const onScroll = () => {
        const scroller = this.scroller()?.nativeElement.getBoundingClientRect();
        const box = anchor.getBoundingClientRect();
        if (scroller && (box.bottom < scroller.top || box.top > scroller.bottom)) {
          this.card.set(null);
          return;
        }
        this.place(card);
      };
      const scroller = this.scroller()?.nativeElement;
      scroller?.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("scroll", onScroll, { passive: true, capture: true });
      window.addEventListener("resize", onScroll);
      const close = element.querySelector<HTMLElement>(".ui-asqc__card-close");
      close?.focus();
      onCleanup(() => {
        scroller?.removeEventListener("scroll", onScroll);
        window.removeEventListener("scroll", onScroll, { capture: true });
        window.removeEventListener("resize", onScroll);
        try {
          element.hidePopover?.();
        } catch {
          /* not open */
        }
      });
    });

    effect((onCleanup) => {
      const card = this.card();
      if (!card) return;
      const onKey = (event: KeyboardEvent) => {
        if (event.key !== "Escape") return;
        this.card.set(null);
        if (card.kind === "message") {
          this.onSelect.emit(null);
          this.list()
            ?.nativeElement.querySelector<HTMLElement>(`[data-seq-message="${card.id}"]`)
            ?.focus();
        } else {
          this.anchorOf(card)?.focus();
        }
      };
      document.addEventListener("keydown", onKey);
      onCleanup(() => document.removeEventListener("keydown", onKey));
    });
  }

  protected colorOf(id: string): string {
    return this.colors().get(id) ?? "var(--ui-asqc-blue)";
  }

  protected isTime(value: number | undefined): value is number {
    return isTime(value);
  }

  protected timeText(ms: number | undefined): string {
    return isTime(ms) ? this.renderTime()(ms) : "";
  }

  protected bitsOf(id: string): boolean[] {
    return bitsOf(id);
  }

  protected bitStyle(bit: number): string {
    return cssText({ animationDelay: `${((bit % 3) + Math.floor(bit / 3)) * 120}ms` });
  }

  protected isBusy(participant: SeqParticipant): boolean {
    return (
      this.running() &&
      (participant.kind ?? "agent") === "agent" &&
      this.working().has(participant.id)
    );
  }

  protected isParticipantOpen(id: string): boolean {
    const card = this.card();
    return card?.kind === "participant" && card.id === id;
  }

  protected isMessageOpen(id: string): boolean {
    const card = this.card();
    return card?.kind === "message" && card.id === id;
  }

  protected isMessageDim(id: string): boolean {
    const card = this.card();
    return card?.kind === "message" && card.id !== id;
  }

  protected isBarOpen(id: string): boolean {
    return this.bars().some((bar) => bar.id === id && bar.open);
  }

  protected messageName(row: Row): string {
    const from = this.known()[row.from]?.name ?? row.message.from;
    const to = this.known()[row.to]?.name ?? row.message.to;
    const words = [`${from} to ${to}`];
    if (row.message.label) words.push(row.message.label);
    if (row.message.kind === "reply") words.push("reply");
    if (row.message.status) words.push(row.message.status);
    if (isTime(row.message.at)) words.push(this.renderTime()(row.message.at));
    return words.join(", ");
  }

  protected replyDelay(message: SeqMessage): number {
    const reply = this.replies().get(message.id);
    return Math.max(0, (reply?.at ?? message.at ?? 0) - (message.at ?? 0));
  }

  protected xOf(column: number): string {
    return `calc(var(--ui-asqc-g) + (100% - var(--ui-asqc-g)) * ${(column + 0.5) / this.count()})`;
  }

  protected laneLeft(column: number): string {
    return `calc(var(--ui-asqc-g) + (100% - var(--ui-asqc-g)) * ${column / this.count()})`;
  }

  protected laneWidth(span: number): string {
    return `calc((100% - var(--ui-asqc-g)) * ${span / this.count()})`;
  }

  protected chipMax(): string {
    return `calc(calc((100% - var(--ui-asqc-g)) * ${1 / this.count()}) - 6px)`;
  }

  protected chipStyle(index: number, color: string): string {
    return cssText({ left: this.xOf(index), maxWidth: this.chipMax(), "--ui-asqc-c": color });
  }

  protected lifeStyle(index: number): string {
    return cssText({ left: this.xOf(index), top: "-8px", height: `${this.bodyHeight() + 8}px` });
  }

  protected frameStyle(group: FrameGroup): string {
    const top = group.first.top - 4;
    const height = group.last.top + group.last.height + 4 - top;
    return cssText({
      left: this.laneLeft(group.first.start),
      width: this.laneWidth(group.first.end - group.first.start + 1),
      top: `${top}px`,
      height: `${height}px`,
    });
  }

  protected barStyle(bar: Bar): string {
    return cssText({
      left: `calc(${this.xOf(bar.column)} - 3px)`,
      top: `${bar.top}px`,
      height: `${bar.height}px`,
      "--ui-asqc-c": bar.color,
    });
  }

  protected rowStyle(row: Row): string {
    return cssText({ top: `${row.top}px`, "--ui-asqc-c": row.color });
  }

  protected loopStyle(row: Row): string {
    return cssText({
      left:
        row.from >= this.count() - 1 ? `calc(${this.xOf(row.from)} - 22px)` : this.xOf(row.from),
    });
  }

  protected selfLabelStyle(row: Row): string {
    return cssText({
      left:
        row.from >= this.count() - 1
          ? `calc(${this.xOf(row.from)} - 34px)`
          : `calc(${this.xOf(row.from)} + 34px)`,
      width: "min(240px, 45%)",
    });
  }

  protected arrowStyle(row: Row): string {
    return cssText({
      left: this.xOf(Math.min(row.from, row.to)),
      width: `calc((100% - var(--ui-asqc-g)) * ${Math.abs(row.to - row.from) / this.count()})`,
    });
  }

  protected labelStyle(row: Row): string {
    return cssText({
      left: this.xOf(Math.min(row.from, row.to)),
      width: `calc((100% - var(--ui-asqc-g)) * ${Math.abs(row.to - row.from) / this.count()})`,
    });
  }

  protected measureEdges(): void {
    const scroller = this.scroller()?.nativeElement;
    if (!scroller) return;
    const start = scroller.scrollLeft > 1;
    const end = scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 1;
    this.edges.update((current) =>
      current.start === start && current.end === end ? current : { start, end },
    );
  }

  protected toggleParticipant(id: string): void {
    const current = this.card();
    this.card.set(
      current?.kind === "participant" && current.id === id ? null : { kind: "participant", id },
    );
  }

  protected toggleMessage(row: Row): void {
    const open = this.isMessageOpen(row.message.id);
    this.card.set(open ? null : { kind: "message", id: row.message.id });
    this.onSelect.emit(open ? null : row.message);
  }

  protected onRowKey(event: KeyboardEvent, row: Row): void {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    this.toggleMessage(row);
  }

  protected onListKey(event: KeyboardEvent): void {
    if (event.defaultPrevented) return;
    const rows = this.rows();
    if (rows.length === 0) return;
    const key = event.key;
    if (key === "ArrowDown" || key === "ArrowUp") {
      event.preventDefault();
      this.focusAt(this.focusRow() + (key === "ArrowDown" ? 1 : -1));
      return;
    }
    if (key === "Home" || key === "End") {
      event.preventDefault();
      this.focusAt(key === "Home" ? 0 : rows.length - 1);
      return;
    }
    if (key === "Enter" || key === " ") {
      const row = rows[this.focusRow()];
      if (!row) return;
      event.preventDefault();
      this.toggleMessage(row);
    }
  }

  private focusAt(index: number): void {
    const rows = this.rows();
    if (rows.length === 0) return;
    const clamped = Math.max(0, Math.min(rows.length - 1, index));
    this.focusRow.set(clamped);
    const id = rows[clamped]?.message.id;
    this.list()?.nativeElement.querySelector<HTMLElement>(`[data-seq-message="${id}"]`)?.focus();
  }

  private anchorOf(card: OpenCard): HTMLElement | null {
    const root: HTMLElement = this.host.nativeElement;
    if (card.kind === "participant") {
      const index = this.columns().get(card.id);
      return index === undefined
        ? null
        : ((root.querySelectorAll<HTMLElement>(".ui-asqc__head-chip")[index] ??
            null) as HTMLElement | null);
    }
    return root.querySelector<HTMLElement>(`[data-seq-message="${card.id}"]`);
  }

  private place(card: OpenCard): void {
    const element = this.cardEl()?.nativeElement;
    const anchor = this.anchorOf(card);
    if (!element || !anchor) return;
    const box = anchor.getBoundingClientRect();
    const frame = this.scroller()?.nativeElement.getBoundingClientRect();
    const width = Math.min(248, window.innerWidth - 24);
    const height = element.offsetHeight || 120;
    const min = frame ? frame.left + 8 : 8;
    const max = (frame ? frame.right : window.innerWidth) - 8;
    const clamp = (value: number) => Math.min(Math.max(value, min), Math.max(min, max - width));
    let left: number;
    let top: number;
    if (window.innerWidth < 480) {
      left = clamp(box.left);
      top = box.bottom + 6;
    } else if (card.kind === "participant") {
      left = clamp(box.left + box.width / 2 - width / 2);
      top = box.bottom + 6;
    } else {
      const right = box.right + 8;
      left = right + width <= max ? right : clamp(box.left - width - 8);
      top = box.top - 4;
    }
    const ceiling = frame ? frame.bottom : window.innerHeight;
    top = Math.min(top, Math.max(8, ceiling - height - 8));
    element.style.left = `${Math.round(left)}px`;
    element.style.top = `${Math.round(top)}px`;
  }
}
