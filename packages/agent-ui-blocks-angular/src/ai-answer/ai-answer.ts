import { NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  input,
  output,
  signal,
  TemplateRef,
  untracked,
  viewChild,
} from "@angular/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/ai-answer/ai-answer.css";

export interface AnswerSource {
  name: string;
  title: string;
  href?: string;
  /** Rendered favicon; hidden when it fails to load. */
  icon?: TemplateRef<unknown> | null;
  /** Shown in the single-source popover. */
  snippet?: string;
}

export type AnswerBlock = { kind: "p"; tokens: Token[] } | { kind: "ul"; items: Token[][] };

export interface AiAnswerProps {
  question?: string;
  sources: AnswerSource[];
  answer: string;
  streaming?: boolean;
  animate?: boolean;
  speed?: number;
  followUps?: string[];
  onFollowUp?: (question: string) => void;
  onRegenerate?: () => void;
  onStop?: () => void;
  onFeedback?: (kind: "up" | "down", reason?: string) => void;
  feedbackReasons?: string[];
  onCopy?: (text: string) => void;
  framed?: boolean;
  className?: string;
}

interface CiteToken {
  i: number;
  kind: "cite";
  ids: number[];
}

interface WordToken {
  i: number;
  kind: "word";
  text: string;
  bold?: boolean;
}

type ParsedToken = WordToken | CiteToken;

export type Token = ParsedToken;

/** Parses **bold** words and [1], [2, 3] citations into a stream of indexed tokens. */
function makeTokenizer(): (line: string) => ParsedToken[] {
  let index = 0;
  return (line: string): ParsedToken[] => {
    const tokens: ParsedToken[] = [];
    for (const piece of line.split(/(\*\*[^*]+\*\*|\[\d+(?:\s*,\s*\d+)*\])/)) {
      if (!piece) continue;
      const cite = /^\[([\d,\s]+)\]$/.exec(piece);
      if (cite) {
        const ids = cite[1]!
          .split(",")
          .map((entry) => Number(entry) - 1)
          .filter((entry) => entry >= 0);
        if (!ids.length) continue;
        const last = tokens[tokens.length - 1];
        if (last?.kind === "cite") last.ids = [...new Set([...last.ids, ...ids])];
        else tokens.push({ i: index++, kind: "cite", ids });
        continue;
      }
      const bold = piece.startsWith("**");
      const text = bold ? piece.slice(2, -2) : piece;
      for (const part of text.match(/\S+\s*|\s+/g) ?? []) {
        const last = tokens[tokens.length - 1];
        if (!part.trim()) {
          if (last?.kind === "word") last.text += part;
          continue;
        }
        tokens.push({ i: index++, kind: "word", text: part, bold });
      }
    }
    return tokens;
  };
}

/** Markdown → the plain text Copy writes, with a numbered source list. */
export function answerToPlainText(answer: string, sources: AnswerSource[]): string {
  const stripped = answer
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(
      /\s*\[(\d+(?:\s*,\s*\d+)*)\]/g,
      (_match, ids: string) => ` [${ids.replace(/\s/g, "")}]`,
    )
    .trim();
  if (!sources.length) return stripped;
  return `${stripped}\n\nSources:\n${sources
    .map((source, at) => `[${at + 1}] ${source.title}${source.href ? ` – ${source.href}` : ""}`)
    .join("\n")}`;
}

function parseBlocks(answer: string): { blocks: AnswerBlock[]; total: number } {
  const blocks: AnswerBlock[] = [];
  const tokenize = makeTokenizer();
  for (const paragraph of answer.split(/\n\s*\n/)) {
    const lines = paragraph.split("\n").filter((line) => line.trim());
    if (!lines.length) continue;
    if (lines.every((line) => /^\s*[-*]\s/.test(line))) {
      blocks.push({
        kind: "ul",
        items: lines.map((line) => tokenize(line.replace(/^\s*[-*]\s/, ""))),
      });
    } else {
      blocks.push({ kind: "p", tokens: tokenize(lines.join(" ")) });
    }
  }
  const total = blocks.reduce(
    (sum, block) => sum + (block.kind === "p" ? block.tokens : block.items.flat()).length,
    0,
  );
  return { blocks, total };
}

const ICONS = {
  copy: "M5.5 2A1.5 1.5 0 0 0 4 3.5V4h5A3 3 0 0 1 12 7v5h.5a1.5 1.5 0 0 0 1.5-1.5v-7A1.5 1.5 0 0 0 12.5 2h-7ZM3.5 5A1.5 1.5 0 0 0 2 6.5v6A1.5 1.5 0 0 0 3.5 14H9a1.5 1.5 0 0 0 1.5-1.5v-6A1.5 1.5 0 0 0 9 5H3.5Z",
  check:
    "M1.5 8a6.5 6.5 0 1 1 13 0 6.5 6.5 0 0 1-13 0Zm8.9-1.2a.5.5 0 0 0-.8-.6L7.44 9.23 6.35 8.15a.5.5 0 1 0-.7.7l1.5 1.5a.5.5 0 0 0 .76-.06l2.5-3.5Z",
  redo: "M13 8a5 5 0 1 1-1.46-3.54M13 2.5v2.5h-2.5",
  thumb:
    "M4.5 7v6.5H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h1.5Zm1 6.5h5.95a1.5 1.5 0 0 0 1.47-1.2l.86-4.3A1.5 1.5 0 0 0 12.31 6.2H9.5l.42-2.08A1.4 1.4 0 0 0 7.3 3.1L5.5 6.8v6.7Z",
  chevron:
    "M10.85 7.65a.5.5 0 0 1 0 .7L7.2 12a.5.5 0 0 1-.7-.7L9.79 8 6.5 4.7a.5.5 0 1 1 .7-.7l3.65 3.65Z",
};

const READING_MS = 700;
const STAGGER = 90;
const SHOWN_SOURCES = 3;
const numberFormat = new Intl.NumberFormat("en");
let nextId = 0;

function secondsLabel(value: number): string {
  if (value < 60) return `${value}s`;
  const seconds = Math.round(value);
  if (seconds < 3600)
    return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, "0")}s`;
  return `${Math.floor(seconds / 3600)}h ${String(Math.floor((seconds % 3600) / 60)).padStart(2, "0")}m`;
}

function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

type Phase = "reading" | "writing" | "done" | "stopped";

interface DrawerState {
  ids: number[];
  left: number;
  top: number;
  width: number;
}

interface TextView {
  kind: "word" | "cite";
  i: number;
  text?: string;
  bold?: boolean;
  ids?: number[];
  name?: string;
  label?: string;
  more?: number;
  lit?: boolean;
  caret?: boolean;
}

interface BlockView {
  kind: "p" | "ul";
  tokens?: TextView[];
  items?: TextView[][];
}

@Component({
  selector: "dz-ai-answer",
  imports: [NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      #root
      [attr.class]="rootClass()"
      [attr.data-phase]="phase()"
      [attr.data-framed]="framed() ? '' : null"
      (mouseleave)="hovered.set(null)"
    >
      <div class="ui-ansc__card">
        <div #body class="ui-ansc__body">
          <div #inner class="ui-ansc__inner">
            @if (question()) {
              <h3 class="ui-ansc__question" dir="auto">{{ question() }}</h3>
            }
            @if (sources().length > 0) {
              <div
                class="ui-ansc__sources"
                aria-label="Sources"
                role="list"
                [attr.data-more]="sources().length > shownSourcesLimit ? '' : null"
                [attr.data-more-narrow]="sources().length > 2 ? '' : null"
              >
                @for (source of shownSources(); track $index; let at = $index) {
                  <div role="listitem" class="ui-ansc__source-wrap">
                    @if (source.href) {
                      <a
                        class="ui-ansc__source"
                        [attr.data-lit]="litSet().has(at) ? '' : null"
                        [attr.style]="sourceDelay(at)"
                        [href]="source.href"
                        target="_blank"
                        rel="noreferrer"
                        (mouseenter)="hovered.set([at])"
                        (mouseleave)="hovered.set(null)"
                      >
                        <ng-container
                          *ngTemplateOutlet="sourceContent; context: { $implicit: source, at }"
                        />
                      </a>
                    } @else {
                      <div
                        class="ui-ansc__source"
                        [attr.data-lit]="litSet().has(at) ? '' : null"
                        [attr.style]="sourceDelay(at)"
                        (mouseenter)="hovered.set([at])"
                        (mouseleave)="hovered.set(null)"
                      >
                        <ng-container
                          *ngTemplateOutlet="sourceContent; context: { $implicit: source, at }"
                        />
                      </div>
                    }
                  </div>
                }
                @if (sources().length > 2) {
                  <div role="listitem" class="ui-ansc__source-wrap ui-ansc__rest-wrap">
                    <div
                      class="ui-ansc__source ui-ansc__rest"
                      [attr.data-lit]="wideLit() ? '' : null"
                      [attr.data-lit-narrow]="narrowLit() ? '' : null"
                      [attr.style]="restDelay()"
                      (mouseenter)="hoverRest($event)"
                      (mouseleave)="hovered.set(null)"
                    >
                      <span class="ui-ansc__rest-count">
                        <span data-wide>+{{ restCount() }}</span>
                        <span data-narrow>+{{ restCountNarrow() }}</span>
                      </span>
                      <span class="ui-ansc__rest-label">more</span>
                    </div>
                  </div>
                }
              </div>
            }
            <div class="ui-ansc__label">
              <svg viewBox="0 0 16 16" class="ui-ansc__mark" aria-hidden="true">
                <path
                  class="ui-ansc__mark-big"
                  d="M6.5 2.2c.2 0 .36.14.4.33.53 2.6 1.4 3.48 4 4.02a.4.4 0 0 1 0 .79c-2.6.53-3.47 1.4-4 4a.4.4 0 0 1-.8 0c-.53-2.6-1.4-3.47-4-4a.4.4 0 0 1 0-.79c2.6-.54 3.47-1.42 4-4.02a.4.4 0 0 1 .4-.33Z"
                />
                <path
                  class="ui-ansc__mark-small"
                  d="M12 9.6c.12 0 .22.08.25.2.28 1.3.72 1.75 2.03 2.03a.25.25 0 0 1 0 .49c-1.31.28-1.75.72-2.03 2.03a.25.25 0 0 1-.5 0c-.28-1.31-.72-1.75-2.03-2.03a.25.25 0 0 1 0-.49c1.31-.28 1.75-.73 2.03-2.03a.25.25 0 0 1 .25-.2Z"
                />
              </svg>
              <span
                [attr.class]="
                  settled() ? 'ui-ansc__label-text' : 'ui-ansc__label-text ui-ansc__shimmer'
                "
                [attr.data-text]="label()"
                >{{ label() }}</span
              >
            </div>
            <div class="ui-ansc__answer" [attr.aria-busy]="!settled()">
              @if (phase() === "writing" && shown() === 0) {
                <p><span class="ui-ansc__caret" aria-hidden="true"></span></p>
              }
              @if (phase() === "stopped" && shown() === 0) {
                <p class="ui-ansc__empty">Stopped before answering.</p>
              }
              @for (block of blocks(); track $index) {
                @if (block.kind === "p") {
                  <p dir="auto">
                    @for (token of block.tokens; track token.i) {
                      <ng-container *ngTemplateOutlet="tokenTpl; context: { $implicit: token }" />
                    }
                  </p>
                } @else {
                  <ul>
                    @for (item of block.items; track $index; let at = $index) {
                      @if (item.length && item[0]!.i < shown()) {
                        <li dir="auto">
                          @for (token of item; track token.i) {
                            <ng-container
                              *ngTemplateOutlet="tokenTpl; context: { $implicit: token }"
                            />
                          }
                        </li>
                      }
                    }
                  </ul>
                }
              }
            </div>
            @if (phase() === "done" && followUps().length > 0) {
              <div class="ui-ansc__follow">
                <span class="ui-ansc__follow-label">Related</span>
                @for (entry of followUps(); track $index; let at = $index) {
                  <button
                    type="button"
                    class="ui-ansc__follow-item"
                    [attr.style]="followDelay(at)"
                    (click)="onFollowUp.emit(entry)"
                  >
                    <span dir="auto">{{ entry }}</span>
                    <svg viewBox="0 0 16 16" class="ui-ansc__glyph" data-solid aria-hidden="true">
                      <path [attr.d]="icons.chevron" />
                    </svg>
                  </button>
                }
              </div>
            }
          </div>
        </div>
        <div class="ui-ansc__foot">
          @if (settled()) {
            <div class="ui-ansc__actions">
              <button
                type="button"
                class="ui-ansc__action"
                [attr.aria-label]="copied() ? 'Copied' : 'Copy answer'"
                (click)="copy()"
              >
                <svg
                  viewBox="0 0 16 16"
                  [attr.class]="copied() ? 'ui-ansc__glyph ui-ansc__ok' : 'ui-ansc__glyph'"
                  data-solid
                  aria-hidden="true"
                >
                  <path [attr.d]="copied() ? icons.check : icons.copy" />
                </svg>
              </button>
              <button
                type="button"
                class="ui-ansc__action ui-ansc__redo"
                ariaLabel="Regenerate"
                (click)="regenerate()"
              >
                <svg viewBox="0 0 16 16" class="ui-ansc__glyph" aria-hidden="true">
                  <path [attr.d]="icons.redo" />
                </svg>
              </button>
              <button
                type="button"
                class="ui-ansc__action"
                ariaLabel="Good answer"
                [attr.aria-pressed]="vote() === 'up'"
                (click)="voteOn('up')"
              >
                <svg viewBox="0 0 16 16" class="ui-ansc__glyph" data-solid aria-hidden="true">
                  <path [attr.d]="icons.thumb" />
                </svg>
              </button>
              <button
                type="button"
                class="ui-ansc__action ui-ansc__down"
                ariaLabel="Bad answer"
                [attr.aria-pressed]="vote() === 'down'"
                (click)="voteOn('down')"
              >
                <svg viewBox="0 0 16 16" class="ui-ansc__glyph" data-solid aria-hidden="true">
                  <path [attr.d]="icons.thumb" />
                </svg>
              </button>
            </div>
          } @else {
            <button type="button" class="ui-ansc__stop" (click)="stop()">
              <span class="ui-ansc__stop-icon" aria-hidden="true"></span>
              Stop
            </button>
          }
          @if (settled()) {
            <span class="ui-ansc__status" aria-live="polite" [attr.title]="status()">
              @if (status().startsWith("Answered in ")) {
                <span class="ui-ansc__status-lead">Answered in </span>{{ status().slice(12) }}
              } @else {
                {{ status() }}
              }
            </span>
          }
        </div>
        <div class="ui-ansc__reasons" [attr.data-open]="vote() === 'down' && !thanks() ? '' : null">
          <div>
            @for (reason of feedbackReasons(); track $index) {
              <button
                type="button"
                [attr.dir]="'auto'"
                [attr.tabindex]="vote() === 'down' && !thanks() ? 0 : -1"
                (click)="reasonOn(reason)"
              >
                {{ reason }}
              </button>
            }
          </div>
        </div>
      </div>
      @if (drawer(); as open) {
        <div
          [id]="id"
          role="tooltip"
          class="ui-ansc__pop"
          [attr.style]="drawerStyle(open)"
          (mouseenter)="keepDrawer()"
          (mouseleave)="closeDrawer()"
        >
          @for (entry of open.ids; track entry) {
            @if (sources()[entry]; as source) {
              <a
                class="ui-ansc__pop-item"
                [href]="source.href ?? null"
                target="_blank"
                rel="noreferrer"
                tabindex="-1"
              >
                <span class="ui-ansc__site">
                  @if (source.icon) {
                    <span class="ui-ansc__favicon" (error)="hideFavicon($event)">
                      <ng-container *ngTemplateOutlet="source.icon" />
                    </span>
                  }
                  <span class="ui-ansc__site-name">{{ drawerHost(source) }}</span>
                  <span class="ui-ansc__num">{{ entry + 1 }}</span>
                </span>
                <span class="ui-ansc__pop-title" dir="auto">{{ source.title }}</span>
                @if (source.snippet && open.ids.length === 1) {
                  <span class="ui-ansc__snippet" dir="auto">{{ source.snippet }}</span>
                }
              </a>
            }
          }
        </div>
      }
    </div>

    <ng-template #sourceContent let-source let-at="at">
      <span class="ui-ansc__site">
        @if (source.icon) {
          <span class="ui-ansc__favicon" (error)="hideFavicon($event)">
            <ng-container *ngTemplateOutlet="source.icon" />
          </span>
        }
        <span class="ui-ansc__site-name" [attr.title]="source.name">{{ source.name }}</span>
        <span class="ui-ansc__num">{{ at + 1 }}</span>
      </span>
      <span class="ui-ansc__title" dir="auto" [attr.title]="source.title">{{ source.title }}</span>
    </ng-template>

    <ng-template #tokenTpl let-token>
      @if (token.kind === "word") {
        <span class="ui-ansc__w" [attr.data-bold]="token.bold ? 'true' : null"
          >{{ token.text }}
          @if (token.caret) {
            <span class="ui-ansc__caret" aria-hidden="true"></span>
          }
        </span>
      } @else {
        <span class="ui-ansc__w">
          <button
            type="button"
            class="ui-ansc__cite"
            [title]="token.label ?? ''"
            [attr.data-lit]="token.lit ? '' : null"
            [attr.aria-label]="'Source: ' + (token.label ?? '')"
            [attr.aria-describedby]="drawerFor(token.ids) ? id : null"
            (mouseenter)="chipOpen(token.ids!, anchorOf($event))"
            (mouseleave)="chipClose()"
            (focusin)="chipOpen(token.ids!, anchorOf($event))"
            (focusout)="chipClose()"
            (click)="chipToggle(token.ids!, anchorOf($event))"
            (keydown)="citeKey($event)"
          >
            <span class="ui-ansc__cite-name">{{ token.name }}</span>
            @if (token.more) {
              <span class="ui-ansc__more">+{{ token.more }}</span>
            }
          </button>
          @if (token.caret) {
            <span class="ui-ansc__caret" aria-hidden="true"></span>
          }
        </span>
      }
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AiAnswer {
  private readonly rootRef = viewChild<ElementRef<HTMLElement>>("root");
  private readonly bodyRef = viewChild<ElementRef<HTMLElement>>("body");
  private readonly innerRef = viewChild<ElementRef<HTMLElement>>("inner");
  private readonly drawerTimer = signal<number | null>(null);
  private lastAnswer = "";
  private startedAt = 0;
  private shownRef = 0;
  protected lastAnchor: HTMLElement | null = null;
  protected readonly id = `dz-ai-answer-${nextId++}`;

  readonly question = input<string>();
  readonly sources = input.required<AnswerSource[]>();
  readonly answer = input.required<string>();
  readonly streaming = input(false);
  readonly animate = input(true);
  readonly speed = input(38);
  readonly followUps = input<string[]>([]);
  readonly feedbackReasons = input<string[]>([
    "Not accurate",
    "Wrong source",
    "Too long",
    "Out of date",
  ]);
  readonly framed = input(false);
  readonly className = input("");

  readonly onFollowUp = output<string>();
  readonly onRegenerate = output<void>();
  readonly onStop = output<void>();
  readonly onFeedback = output<{ kind: "up" | "down"; reason?: string }>();
  readonly onCopy = output<string>();

  readonly round = signal(0);
  readonly phase = signal<Phase>("reading");
  readonly shown = signal(0);
  readonly seconds = signal(0);
  readonly vote = signal<"up" | "down" | null>(null);
  readonly thanks = signal<string | null>(null);
  readonly copied = signal(false);
  readonly drawer = signal<DrawerState | null>(null);
  readonly hovered = signal<number[] | null>(null);

  protected readonly icons = ICONS;
  protected readonly shownSourcesLimit = SHOWN_SOURCES;
  protected readonly parsed = computed(() => parseBlocks(this.answer()));
  protected readonly total = computed(() => this.parsed().total);
  protected readonly settled = computed(
    () => this.phase() === "done" || this.phase() === "stopped",
  );
  protected readonly frozen = computed(() => !this.animate() || reducedMotion());
  protected readonly pace = computed(() =>
    Number.isFinite(this.speed()) && this.speed() > 0 ? this.speed() : 38,
  );
  protected readonly rootClass = computed(() => cn("ui-ansc", this.className()));
  protected readonly shownSources = computed(() => this.sources().slice(0, SHOWN_SOURCES));
  protected readonly restCount = computed(() =>
    numberFormat.format(Math.max(0, this.sources().length - SHOWN_SOURCES)),
  );
  protected readonly restCountNarrow = computed(() =>
    numberFormat.format(Math.max(0, this.sources().length - SHOWN_SOURCES + 1)),
  );

  protected readonly litSet = computed(() => {
    const open = this.drawer();
    return new Set<number>(open ? open.ids : (this.hovered() ?? []));
  });
  protected readonly wideLit = computed(() =>
    [...this.litSet()].some((entry) => entry >= SHOWN_SOURCES),
  );
  protected readonly narrowLit = computed(() => [...this.litSet()].some((entry) => entry >= 2));

  protected readonly status = computed(() => {
    if (this.copied()) return "Copied";
    if (this.vote() === "up" || this.thanks()) return "Thanks for the feedback";
    if (this.vote() === "down") return "What went wrong?";
    if (this.phase() === "stopped") return "Stopped";
    return `Answered in ${secondsLabel(this.seconds())}`;
  });
  protected readonly label = computed(() => {
    if (this.phase() === "reading") {
      return `Reading ${numberFormat.format(this.sources().length)} ${this.sources().length === 1 ? "source" : "sources"}`;
    }
    return this.phase() === "writing" ? "Writing" : "Answer";
  });

  protected readonly blocks = computed<BlockView[]>(() => {
    const shown = this.shown();
    const writing = this.phase() === "writing";
    const lit = this.litSet();
    const sources = this.sources();
    const view = (token: ParsedToken, caret: boolean): TextView => {
      if (token.kind === "word") {
        return { kind: "word", i: token.i, text: token.text, bold: token.bold, caret };
      }
      const ids = token.ids;
      const first = sources[ids[0]!];
      return {
        kind: "cite",
        i: token.i,
        ids,
        name: first?.name ?? "",
        label: ids.map((id) => sources[id]?.title ?? "").join(", "),
        more: ids.length > 1 ? ids.length - 1 : 0,
        lit: ids.some((id) => lit.has(id)),
        caret,
      };
    };
    const visible = (token: ParsedToken): boolean => token.i < shown;
    return this.parsed().blocks.flatMap((block): BlockView[] => {
      const tokens = block.kind === "p" ? block.tokens : block.items.flat();
      if (!tokens.length || tokens[0]!.i >= shown) return [];
      const caretAt = writing ? shown - 1 : -2;
      if (block.kind === "p") {
        return [
          { kind: "p", tokens: block.tokens.filter(visible).map((t) => view(t, t.i === caretAt)) },
        ];
      }
      return [
        {
          kind: "ul",
          items: block.items.map((item) =>
            item.filter(visible).map((token) => view(token, token.i === caretAt)),
          ),
        },
      ];
    });
  });

  constructor() {
    effect(() => {
      const answer = this.answer();
      if (!answer.startsWith(this.lastAnswer)) this.round.update((value) => value + 1);
      this.lastAnswer = answer;
    });

    effect((onCleanup) => {
      this.round();
      const frozen = untracked(this.frozen);
      const sources = untracked(this.sources);
      this.startedAt = performance.now();
      this.shownRef = 0;
      this.shown.set(0);
      this.vote.set(null);
      this.thanks.set(null);
      this.copied.set(false);
      this.drawer.set(null);
      if (frozen) {
        this.shownRef = Number.POSITIVE_INFINITY;
        this.shown.set(Number.POSITIVE_INFINITY);
        this.phase.set("writing");
        if (!untracked(this.streaming)) {
          this.seconds.set(
            Math.max(0.1, Math.round((performance.now() - this.startedAt) / 100) / 10),
          );
          this.phase.set("done");
        }
        return;
      }
      this.phase.set("reading");
      const delay = sources.length ? READING_MS + Math.min(sources.length, 4) * STAGGER : 0;
      const timer = window.setTimeout(() => this.phase.set("writing"), delay);
      onCleanup(() => window.clearTimeout(timer));
    });

    effect((onCleanup) => {
      if (this.phase() !== "writing") return;
      const total = this.total();
      const streaming = this.streaming();
      const pace = this.pace();
      let frame = 0;
      let now = performance.now();
      const tick = (time: number): void => {
        this.shownRef = Math.min(total, this.shownRef + ((time - now) / 1000) * pace);
        now = time;
        this.shown.set(Math.floor(this.shownRef));
        if (this.shownRef >= total && !streaming) {
          this.seconds.set(
            Math.max(0.1, Math.round((performance.now() - this.startedAt) / 100) / 10),
          );
          this.phase.set("done");
          return;
        }
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      onCleanup(() => cancelAnimationFrame(frame));
    });

    effect((onCleanup) => {
      const body = this.bodyRef()?.nativeElement;
      const inner = this.innerRef()?.nativeElement;
      if (!body || !inner) return;
      const sync = (): void => {
        body.style.height = `${inner.offsetHeight}px`;
      };
      sync();
      if (typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(sync);
      observer.observe(inner);
      onCleanup(() => observer.disconnect());
    });

    effect((onCleanup) => {
      if (!this.copied()) return;
      const timer = window.setTimeout(() => this.copied.set(false), 1800);
      onCleanup(() => window.clearTimeout(timer));
    });
  }

  protected sourceDelay(at: number): string {
    return `animation-delay: ${this.frozen() ? "0ms" : `${120 + at * STAGGER}ms`};`;
  }
  protected restDelay(): string {
    return `animation-delay: ${this.frozen() ? "0ms" : "390ms"};`;
  }
  protected followDelay(at: number): string {
    return `animation-delay: ${this.frozen() ? 0 : 80 + at * 60}ms;`;
  }
  protected drawerStyle(open: DrawerState): string {
    return `left: ${open.left}px; top: ${open.top}px; width: ${open.width}px;`;
  }
  protected drawerHost(source: AnswerSource): string {
    return source.href
      ? source.href.replace(/^https?:\/\/(www\.)?/, "").split("/")[0]!
      : source.name;
  }
  protected hideFavicon(event: Event): void {
    (event.target as HTMLElement).hidden = true;
  }
  protected anchorOf(event: Event): HTMLElement | null {
    const target = event.target as HTMLElement;
    const anchor = target.closest("button") ?? target.querySelector?.("button") ?? null;
    this.lastAnchor = anchor;
    return anchor;
  }
  protected drawerFor(ids: number[] | undefined): boolean {
    return !!ids && this.drawer()?.ids === ids;
  }
  protected citeKey(event: KeyboardEvent): void {
    if (event.key === "Escape") this.drawer.set(null);
  }
  protected hoverRest(event: Event): void {
    const element = event.currentTarget as HTMLElement;
    const visibleCount =
      Number(getComputedStyle(element).getPropertyValue("--ui-ansc-shown")) || SHOWN_SOURCES;
    this.hovered.set(
      Array.from(
        { length: Math.max(0, this.sources().length - visibleCount) },
        (_, at) => visibleCount + at,
      ),
    );
  }
  protected chipOpen(ids: number[], anchor: HTMLElement | null): void {
    if (anchor) this.openDrawer(ids, anchor);
  }
  protected chipClose(): void {
    this.closeDrawer();
  }
  protected chipToggle(ids: number[], anchor: HTMLElement | null): void {
    if (anchor) this.openDrawer(ids, anchor);
  }
  protected keepDrawer(): void {
    this.clearDrawerTimer();
  }
  protected closeDrawer(): void {
    this.clearDrawerTimer();
    this.drawerTimer.set(window.setTimeout(() => this.drawer.set(null), 140));
  }
  private clearDrawerTimer(): void {
    const timer = this.drawerTimer();
    if (timer !== null) window.clearTimeout(timer);
    this.drawerTimer.set(null);
  }
  private openDrawer(ids: number[], anchor: HTMLElement): void {
    this.clearDrawerTimer();
    const root = this.rootRef()?.nativeElement;
    if (!root) return;
    const rootRect = root.getBoundingClientRect();
    const rect = anchor.getBoundingClientRect();
    const width = Math.min(300, rootRect.width - 16);
    const left = Math.max(
      8,
      Math.min(rootRect.width - width - 8, rect.left - rootRect.left + rect.width / 2 - width / 2),
    );
    this.drawer.set({ ids, left, top: rect.bottom - rootRect.top + 6, width });
  }
  protected copy(): void {
    const text = answerToPlainText(this.answer(), this.sources());
    navigator.clipboard?.writeText(text).catch(() => {});
    this.copied.set(true);
    this.onCopy.emit(text);
  }
  protected stop(): void {
    this.seconds.set(Math.max(0.1, Math.round((performance.now() - this.startedAt) / 100) / 10));
    this.phase.set("stopped");
    this.onStop.emit();
  }
  protected regenerate(): void {
    this.round.update((value) => value + 1);
    this.onRegenerate.emit();
  }
  protected voteOn(kind: "up" | "down"): void {
    const next = this.vote() === kind ? null : kind;
    this.vote.set(next);
    this.thanks.set(null);
    if (next === "up") this.onFeedback.emit({ kind: "up" });
  }
  protected reasonOn(reason: string): void {
    this.thanks.set(reason);
    this.onFeedback.emit({ kind: "down", reason });
  }
}
