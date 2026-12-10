import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from "@angular/core";
import type { AfterViewInit } from "@angular/core";
import type { TemplateRef } from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/judge-bracket/judge-bracket.css";

export interface Candidate {
  id: string;
  name: string;
  icon?: TemplateRef<unknown>;
  meta?: string;
  output?: string;
}

export interface JudgeResult {
  winner: string;
  reason?: string;
  scores?: [number, number];
}

export interface JudgeBracketProps {
  candidates: Candidate[];
  results?: Record<string, JudgeResult>;
  comparing?: string;
  judge?: string;
  task?: string;
  onPick?: (winner: Candidate) => void;
  title?: string;
  className?: string;
}

const NO_RESULTS: Record<string, JudgeResult> = {};

const SLOT = 40;
const FIRST_GAP = 4;
const FIRST_HEIGHT = SLOT * 2 + FIRST_GAP;
const ROW_GAP = 16;
const COL_GAP = 28;
const FIRST_PITCH = FIRST_HEIGHT + ROW_GAP;
const MIN_COLUMN = 176;

function roundName(round: number, total: number): string {
  if (round === total - 1) return "Final";
  if (round === total - 2) return "Semifinal";
  if (round === total - 3) return "Quarterfinal";
  return `Round ${round + 1}`;
}

function matchKey(round: number, match: number): string {
  return `${round}:${match}`;
}

function roundSizes(count: number): number[] {
  const sizes: number[] = [];
  let size = Math.max(1, Math.ceil(count / 2));
  while (size >= 1) {
    sizes.push(size);
    if (size === 1) break;
    size = Math.ceil(size / 2);
  }
  return sizes;
}

function winnerOf(
  round: number,
  match: number,
  pair: [Candidate | undefined, Candidate | undefined] | undefined,
  results: Record<string, JudgeResult>,
  byId: Map<string, Candidate>,
): Candidate | undefined {
  if (!pair) return undefined;
  const [upper, lower] = pair;
  if (!upper || !lower) return round === 0 ? (upper ?? lower) : undefined;
  const result = results[matchKey(round, match)];
  if (!result) return undefined;
  return byId.get(result.winner) === upper
    ? upper
    : byId.get(result.winner) === lower
      ? lower
      : undefined;
}

interface Geometry {
  width: number;
  height: number;
  column: number;
  x: number[];
  top: number[][];
  heights: number[][];
  gap: number[][];
  center: number[][];
}

function layout(sizes: number[], width: number): Geometry {
  const rounds = sizes.length;
  const column = Math.max(0, (width - COL_GAP * (rounds - 1)) / Math.max(1, rounds));
  const x = sizes.map((_, round) => round * (column + COL_GAP));
  const top: number[][] = [];
  const heights: number[][] = [];
  const gap: number[][] = [];
  const center: number[][] = [];

  sizes.forEach((size, round) => {
    const roundTop: number[] = [];
    const roundHeight: number[] = [];
    const roundGap: number[] = [];
    const roundCenter: number[] = [];
    const prev = round > 0 ? center[round - 1] : undefined;
    const prevFirst = prev?.[0];
    const prevSecond = prev?.[1];
    const prevPitch =
      prevFirst !== undefined && prevSecond !== undefined ? prevSecond - prevFirst : FIRST_PITCH;
    for (let index = 0; index < size; index += 1) {
      if (round === 0) {
        const centerY = index * FIRST_PITCH + FIRST_HEIGHT / 2;
        roundTop.push(centerY - FIRST_HEIGHT / 2);
        roundHeight.push(FIRST_HEIGHT);
        roundGap.push(FIRST_GAP);
        roundCenter.push(centerY);
        continue;
      }
      const upper = prev?.[index * 2] ?? index * prevPitch * 2;
      const lower = prev?.[index * 2 + 1] ?? upper + prevPitch;
      roundTop.push(upper - SLOT / 2);
      roundHeight.push(lower - upper + SLOT);
      roundGap.push(lower - upper - SLOT);
      roundCenter.push((upper + lower) / 2);
    }
    top.push(roundTop);
    heights.push(roundHeight);
    gap.push(roundGap);
    center.push(roundCenter);
  });

  const firstCount = Math.max(1, sizes[0] ?? 1);
  return {
    width,
    height: firstCount * FIRST_HEIGHT + (firstCount - 1) * ROW_GAP,
    column,
    x,
    top,
    heights,
    gap,
    center,
  };
}

function num(value: number): string {
  return String(Math.round(value * 100) / 100);
}

function edgePath(x0: number, y1: number, x1: number, y2: number): string {
  if (Math.abs(y2 - y1) < 0.5) return `M${num(x0)} ${num(y1)}H${num(x1)}`;
  const spine = (x0 + x1) / 2;
  const dir = y2 > y1 ? 1 : -1;
  const turn = Math.min(6, Math.abs(y2 - y1) / 2, (x1 - x0) / 2);
  return [
    `M${num(x0)} ${num(y1)}`,
    `H${num(spine - turn)}`,
    `Q${num(spine)} ${num(y1)} ${num(spine)} ${num(y1 + dir * turn)}`,
    `V${num(y2 - dir * turn)}`,
    `Q${num(spine)} ${num(y2)} ${num(spine + turn)} ${num(y2)}`,
    `H${num(x1)}`,
  ].join("");
}

interface Match {
  key: string;
  round: number;
  match: number;
  pair: [Candidate | undefined, Candidate | undefined];
  result?: JudgeResult;
  winner?: Candidate;
}

interface SlotView {
  side: 0 | 1;
  candidate?: Candidate;
  isWinner: boolean;
  isLoser: boolean;
  isChamp: boolean;
  score?: number;
  style: string | undefined;
}

interface MatchView extends Match {
  flat: number;
  upper?: Candidate;
  lower?: Candidate;
  disabled: boolean;
  label: string;
  classes: string;
  live: boolean;
  dim: boolean;
  style: string | undefined;
  slots: [SlotView, SlotView];
}

interface LineView {
  id: string;
  state: string;
  d: string;
  step?: number;
  style?: string;
}

interface AnswerView {
  side: 0 | 1;
  candidate?: Candidate;
  isWinner: boolean;
  isLoser: boolean;
  score?: number;
  output: string;
}

interface ShownView {
  key: string;
  name: string;
  meta: string;
  reason?: string;
  answers: [AnswerView, AnswerView];
  canPick: boolean;
}

@Component({
  selector: "dz-judge-bracket",
  imports: [NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      #root
      [attr.class]="rootClass()"
      [attr.data-narrow]="narrow() ? '' : null"
      [attr.data-picking]="open() ? '' : null"
    >
      <header class="ui-jbc__head">
        <span class="ui-jbc__mark">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path
              d="M2 3.5h3.5v9H2M5.5 8h3.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.45"
            />
            <rect x="9.5" y="5.6" width="5" height="4.8" rx="1.4" fill="currentColor" />
          </svg>
        </span>
        <span class="ui-jbc__title">{{ title() }}</span>
        @if (task()) {
          <span class="ui-jbc__task" dir="auto" [attr.title]="task()">{{ task() }}</span>
        }
        <span
          class="ui-jbc__live"
          [attr.data-on]="comparingKey() ? '' : null"
          [attr.aria-hidden]="comparingKey() ? null : 'true'"
        >
          <svg
            class="ui-jbc__spin"
            width="10"
            height="10"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <circle
              cx="12"
              cy="12"
              r="8.5"
              stroke="currentColor"
              strokeOpacity="0.25"
              strokeWidth="3"
            />
            <path
              d="M12 3.5A8.5 8.5 0 0 1 20.5 12"
              stroke="currentColor"
              strokeLinecap="round"
              strokeWidth="3"
            />
          </svg>
          Judging
        </span>
        <span class="ui-jbc__sum" aria-live="polite">{{ summary() }}</span>
      </header>

      <div
        class="ui-jbc__bracket"
        role="group"
        [attr.aria-label]="matchLabel()"
        [attr.style]="matchStyle()"
      >
        @if (narrow()) {
          @for (list of lists(); track list.round) {
            <div class="ui-jbc__list" [attr.data-on]="list.round === undecidedRound() ? '' : null">
              <span class="ui-jbc__list-name">{{ list.name }}</span>
              @for (entry of list.matches; track entry.key) {
                <button
                  uiButton
                  type="button"
                  class="ui-jbc__match ui-jbc__match--row"
                  [attr.data-key]="entry.key"
                  [attr.data-live]="entry.live ? '' : null"
                  [attr.data-dim]="entry.dim ? '' : null"
                  [attr.aria-pressed]="shownKey() === entry.key ? 'true' : 'false'"
                  [attr.aria-label]="entry.label"
                  [disabled]="entry.disabled"
                  [attr.style]="entry.style"
                  (click)="toggle(entry.key)"
                  (keydown)="navigate($event, entry)"
                >
                  <ng-container
                    [ngTemplateOutlet]="matchBody"
                    [ngTemplateOutletContext]="{ entry }"
                  />
                </button>
              }
            </div>
          }
        } @else {
          <div class="ui-jbc__rounds" aria-hidden="true">
            @for (round of roundHeaders(); track round.round) {
              <span
                [attr.data-on]="round.round === undecidedRound() ? '' : null"
                [attr.style]="round.style"
              >
                {{ round.name }}
              </span>
            }
          </div>
          <svg
            class="ui-jbc__lines"
            [attr.width]="width() ? num(geometry().width) : null"
            [attr.height]="num(geometry().height)"
            aria-hidden="true"
          >
            @for (line of lines(); track line.id) {
              @if (line.step !== undefined) {
                <path
                  class="ui-jbc__line ui-jbc__line--path"
                  [attr.d]="line.d"
                  [attr.pathLength]="1"
                  [attr.style]="line.style ?? null"
                />
              } @else {
                <path class="ui-jbc__line" [attr.data-state]="line.state" [attr.d]="line.d" />
              }
            }
          </svg>
          @for (entry of matches(); track entry.key) {
            <button
              uiButton
              type="button"
              [attr.class]="entry.classes"
              [attr.data-key]="entry.key"
              [attr.data-live]="entry.live ? '' : null"
              [attr.data-dim]="entry.dim ? '' : null"
              [attr.aria-pressed]="shownKey() === entry.key ? 'true' : 'false'"
              [attr.aria-label]="entry.label"
              [disabled]="entry.disabled"
              [attr.style]="entry.style"
              (click)="toggle(entry.key)"
              (keydown)="navigate($event, entry)"
            >
              <ng-container [ngTemplateOutlet]="matchBody" [ngTemplateOutletContext]="{ entry }" />
            </button>
          }
        }
      </div>

      @if (shown(); as shown) {
        <section
          class="ui-jbc__panel"
          aria-label="Match"
          aria-live="polite"
          [attr.style]="panelStyle()"
        >
          <div #panel class="ui-jbc__panel-in">
            <div class="ui-jbc__panel-head">
              <span class="ui-jbc__panel-name">{{ shown.name }}</span>
              <span class="ui-jbc__panel-meta">{{ shown.meta }}</span>
            </div>
            <div class="ui-jbc__versus">
              @for (answer of shown.answers; track answer.side) {
                <div
                  class="ui-jbc__answer"
                  [attr.data-won]="answer.isWinner ? '' : null"
                  [attr.data-lost]="answer.isLoser ? '' : null"
                >
                  <div class="ui-jbc__answer-head">
                    @if (answer.candidate?.icon) {
                      <span class="ui-jbc__tile">
                        <ng-container [ngTemplateOutlet]="answer.candidate?.icon ?? null" />
                      </span>
                    }
                    <span class="ui-jbc__answer-name" dir="auto">
                      {{ answer.candidate?.name ?? "To be decided" }}
                    </span>
                    @if (answer.isWinner) {
                      <span class="ui-jbc__badge">Winner</span>
                    }
                    @if (answer.score !== undefined) {
                      <span class="ui-jbc__score">{{ answer.score.toFixed(1) }}</span>
                    }
                  </div>
                  @if (answer.candidate?.meta) {
                    <span class="ui-jbc__answer-meta">{{ answer.candidate?.meta }}</span>
                  }
                  <p
                    class="ui-jbc__output"
                    dir="auto"
                    [attr.tabindex]="answer.candidate?.output ? 0 : null"
                    [attr.aria-label]="
                      answer.candidate?.output ? 'Answer of ' + answer.candidate?.name : null
                    "
                  >
                    {{ answer.output }}
                  </p>
                </div>
              }
            </div>
            @if (shown.reason) {
              <p class="ui-jbc__reason" dir="auto">{{ shown.reason }}</p>
            }
            @if (shown.canPick) {
              <div class="ui-jbc__actions">
                <button uiButton type="button" class="ui-jbc__btn" (click)="pick()">
                  Use {{ champion()!.name }}
                </button>
              </div>
            }
          </div>
        </section>
      }
    </div>

    <ng-template #matchBody let-entry="entry">
      @for (slot of entry.slots; track slot.side) {
        <span
          class="ui-jbc__slot"
          [attr.data-side]="slot.side === 0 ? 'a' : 'b'"
          [attr.data-empty]="slot.candidate ? null : ''"
          [attr.data-won]="slot.isWinner ? '' : null"
          [attr.data-lost]="slot.isLoser ? '' : null"
          [attr.data-champ]="slot.isChamp ? '' : null"
          [attr.style]="slot.style"
        >
          @if (slot.candidate) {
            <span class="ui-jbc__slot-in" [attr.data-arrive]="entry.round > 0 ? '' : null">
              @if (slot.candidate.icon) {
                <span class="ui-jbc__tile">
                  <ng-container [ngTemplateOutlet]="slot.candidate.icon ?? null" />
                </span>
              }
              <span class="ui-jbc__name" dir="auto" [attr.title]="slot.candidate.name">
                {{ slot.candidate.name }}
              </span>
              @if (slot.isChamp) {
                <span class="ui-jbc__cup" aria-label="Winner">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" fill="currentColor" />
                    <path
                      d="M7 6H4.5v1.5A3.5 3.5 0 0 0 8 11M17 6h2.5v1.5A3.5 3.5 0 0 1 16 11M12 14v4M8.5 20h7"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              }
              @if (slot.score !== undefined && !narrow()) {
                <span class="ui-jbc__score">{{ slot.score.toFixed(1) }}</span>
              } @else if (slot.isWinner && !slot.isChamp && !narrow()) {
                <span class="ui-jbc__won" aria-hidden="true">
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M5 14.5C5 14.5 6.5 14.5 8.5 18C8.5 18 14.06 8.83 19 7"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="3"
                    />
                  </svg>
                </span>
              }
            </span>
          } @else if (entry.round === 0 && entry.winner) {
            <span class="ui-jbc__bye">No opponent</span>
          }
        </span>
      }
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JudgeBracket implements AfterViewInit {
  readonly candidates = input.required<Candidate[]>();
  readonly results = input<Record<string, JudgeResult>>(NO_RESULTS);
  readonly comparing = input<string>();
  readonly judge = input<string>();
  readonly task = input<string>();
  readonly title = input("Judge");
  readonly className = input("");
  readonly onPick = output<Candidate>();

  protected readonly num = num;
  protected readonly open = signal<string | null>(null);
  protected readonly width = signal(0);
  protected readonly panelHeight = signal<number | undefined>(undefined);
  private readonly hostRef = viewChild<ElementRef<HTMLElement>>("root");
  private readonly panelRef = viewChild<ElementRef<HTMLElement>>("panel");
  protected readonly matchBody = viewChild.required<TemplateRef<{ entry: MatchView }>>("matchBody");

  protected readonly rootClass = computed(() => cn("ui-jbc", this.className()));
  protected readonly sizes = computed(() => roundSizes(this.candidates().length));
  protected readonly rounds = computed(() => this.sizes().length);
  protected readonly geometry = computed(() => layout(this.sizes(), this.width()));
  protected readonly narrow = computed(
    () => this.width() > 0 && this.geometry().column < MIN_COLUMN,
  );
  protected readonly byId = computed(() => {
    const map = new Map<string, Candidate>();
    this.candidates().forEach((candidate) => map.set(candidate.id, candidate));
    return map;
  });
  protected readonly resolved = computed(() => {
    const table = new Map<string, [Candidate | undefined, Candidate | undefined]>();
    const results = this.results();
    const byId = this.byId();
    this.sizes().forEach((size, round) => {
      for (let match = 0; match < size; match += 1) {
        const key = matchKey(round, match);
        if (round === 0) {
          table.set(key, [this.candidates()[match * 2], this.candidates()[match * 2 + 1]]);
          continue;
        }
        const upper = table.get(matchKey(round - 1, match * 2));
        const lower = table.get(matchKey(round - 1, match * 2 + 1));
        table.set(key, [
          winnerOf(round - 1, match * 2, upper, results, byId),
          winnerOf(round - 1, match * 2 + 1, lower, results, byId),
        ]);
      }
    });
    return table;
  });
  protected readonly comparingKey = computed(() => {
    const key = this.comparing();
    if (!key) return undefined;
    const pair = this.resolved().get(key);
    if (!pair?.[0] || !pair[1]) return undefined;
    return this.results()[key] ? undefined : key;
  });
  protected readonly matches = computed<MatchView[]>(() => {
    const list: MatchView[] = [];
    const results = this.results();
    const byId = this.byId();
    const rounds = this.rounds();
    let flat = 0;
    this.sizes().forEach((size, round) => {
      for (let match = 0; match < size; match += 1) {
        const key = matchKey(round, match);
        const pair = this.resolved().get(key) ?? [undefined, undefined];
        const result = results[key];
        const winner =
          round === 0
            ? Boolean(pair[0]) !== Boolean(pair[1])
              ? (pair[0] ?? pair[1])
              : result
                ? result.winner === pair[0]?.id
                  ? pair[0]
                  : result.winner === pair[1]?.id
                    ? pair[1]
                    : undefined
                : undefined
            : winnerOf(round, match, pair, results, byId);
        const upper = pair[0];
        const lower = pair[1];
        const name = roundName(round, rounds);
        const heading = `${name}${size > 1 ? ` ${match + 1}` : ""}`;
        const bye = upper ?? lower;
        const label =
          round === 0 && Boolean(upper) !== Boolean(lower)
            ? `${heading}: ${bye?.name ?? "to be decided"} moves on without an opponent`
            : `${heading}: ${upper?.name ?? "to be decided"} against ${lower?.name ?? "to be decided"}${
                winner
                  ? `, ${winner.name} won`
                  : this.comparingKey() === key
                    ? ", being judged"
                    : ""
              }`;
        const style = this.narrow()
          ? cssText({ "--ui-jbc-gap": `${FIRST_GAP}px` })
          : cssText({
              left: `${num(this.geometry().x[round] ?? 0)}px`,
              top: `${num(this.geometry().top[round]?.[match] ?? 0)}px`,
              width: `${num(this.geometry().column)}px`,
              height: `${num(this.geometry().heights[round]?.[match] ?? FIRST_HEIGHT)}px`,
              "--ui-jbc-gap": `${num(this.geometry().gap[round]?.[match] ?? FIRST_GAP)}px`,
            });
        list.push({
          key,
          round,
          match,
          pair,
          result,
          winner,
          flat: flat++,
          upper,
          lower,
          disabled: !upper && !lower,
          label,
          classes: this.narrow() ? "ui-jbc__match ui-jbc__match--row" : "ui-jbc__match",
          live: this.comparingKey() === key,
          dim: this.open() !== null && this.open() !== key,
          style,
          slots: [this.slotOf(pair, result, round, 0), this.slotOf(pair, result, round, 1)],
        });
      }
    });
    return list;
  });
  protected readonly champion = computed(() => {
    const matches = this.matches();
    return matches[matches.length - 1]?.winner;
  });
  protected readonly decided = computed(
    () => this.matches().filter((entry) => Boolean(entry.winner)).length,
  );
  protected readonly undecidedRound = computed(() => {
    const matches = this.matches();
    for (let round = 0; round < this.rounds(); round += 1) {
      if (matches.some((entry) => entry.round === round && !entry.winner)) return round;
    }
    return -1;
  });
  protected readonly shown = computed<ShownView | null>(() => {
    const matches = this.matches();
    if (matches.length === 0) return null;
    const comparing = this.comparingKey();
    const comparingMatch = comparing ? matches.find((entry) => entry.key === comparing) : undefined;
    const opened = this.open() ? matches.find((entry) => entry.key === this.open()) : undefined;
    const champion = this.champion();
    const lastDecided = matches.reduce<MatchView | undefined>(
      (found, entry) => (entry.winner ? entry : found),
      undefined,
    );
    const shownMatch =
      opened ??
      comparingMatch ??
      (champion ? matches[matches.length - 1] : (lastDecided ?? matches[0]));
    if (!shownMatch) return null;
    const size = this.sizes()[shownMatch.round] ?? 0;
    const name = `${roundName(shownMatch.round, this.rounds())}${
      size > 1 ? ` ${shownMatch.match + 1}` : ""
    }`;
    const meta =
      comparingMatch === shownMatch
        ? `${this.judge() ?? "The judge"} is comparing…`
        : shownMatch.winner
          ? this.judge()
            ? `Judged by ${this.judge()}`
            : "Judged"
          : "Not judged yet";
    const scores = shownMatch.result?.scores;
    const answers = [0, 1].map((side) => {
      const candidate = shownMatch.pair[side as 0 | 1];
      const isWinner = Boolean(
        shownMatch.result && candidate && shownMatch.result.winner === candidate.id,
      );
      const isLoser = Boolean(
        shownMatch.result && candidate && shownMatch.result.winner !== candidate.id,
      );
      return {
        side: side as 0 | 1,
        candidate,
        isWinner,
        isLoser,
        score: scores?.[side as 0 | 1],
        output:
          candidate?.output ??
          (candidate
            ? "No output given."
            : this.candidates().length
              ? "Waits for the round before."
              : "No attempts yet."),
      };
    }) as [AnswerView, AnswerView];
    return {
      key: shownMatch.key,
      name,
      meta,
      reason: shownMatch.result?.reason,
      answers,
      canPick:
        Boolean(this.champion()) &&
        shownMatch === matches[matches.length - 1] &&
        this.hasPickListener(),
    };
  });
  protected readonly shownKey = computed(() => this.shown()?.key ?? null);
  protected readonly summary = computed(() => {
    const champion = this.champion();
    if (champion) return `${champion.name} wins`;
    const undecided = this.undecidedRound();
    const matches = this.matches().length;
    return undecided >= 0
      ? `${roundName(undecided, this.rounds())} · ${this.decided()}/${matches}`
      : `${this.decided()}/${matches}`;
  });
  protected readonly lists = computed(() =>
    this.sizes().map((_, round) => ({
      round,
      name: roundName(round, this.rounds()),
      matches: this.matches().filter((entry) => entry.round === round),
    })),
  );
  protected readonly roundHeaders = computed(() =>
    this.sizes().map((_, round) => ({
      round,
      name: roundName(round, this.rounds()),
      style: cssText({
        left: `${num(this.geometry().x[round] ?? 0)}px`,
        width: `${num(this.geometry().column)}px`,
      }),
    })),
  );
  protected readonly lines = computed<LineView[]>(() => {
    if (this.narrow()) return [];
    const geometry = this.geometry();
    const matches = this.matches();
    const rounds = this.rounds();
    const champion = this.champion();
    const list: LineView[] = [];
    for (const entry of matches) {
      if (entry.round >= rounds - 1) continue;
      const x0 = (geometry.x[entry.round] ?? 0) + geometry.column;
      const x1 = geometry.x[entry.round + 1] ?? 0;
      const y2 = geometry.center[entry.round]?.[entry.match] ?? 0;
      for (const side of [0, 1] as const) {
        const candidate = entry.pair[side];
        const y1 =
          (geometry.top[entry.round]?.[entry.match] ?? 0) +
          (side === 0 ? SLOT / 2 : (geometry.heights[entry.round]?.[entry.match] ?? 0) - SLOT / 2);
        const state = entry.result
          ? candidate && entry.result.winner === candidate.id
            ? "won"
            : "lost"
          : "open";
        list.push({ id: `${entry.key}-${side}`, state, d: edgePath(x0, y1, x1, y2) });
      }
    }
    if (champion) {
      for (const entry of matches) {
        if (entry.round >= rounds - 1 || entry.winner?.id !== champion.id) continue;
        const side = entry.pair[0]?.id === champion.id ? 0 : 1;
        const x0 = (geometry.x[entry.round] ?? 0) + geometry.column;
        const x1 = geometry.x[entry.round + 1] ?? 0;
        const y2 = geometry.center[entry.round]?.[entry.match] ?? 0;
        const y1 =
          (geometry.top[entry.round]?.[entry.match] ?? 0) +
          (side === 0 ? SLOT / 2 : (geometry.heights[entry.round]?.[entry.match] ?? 0) - SLOT / 2);
        list.push({
          id: `${entry.key}:path`,
          state: "",
          d: edgePath(x0, y1, x1, y2),
          step: entry.round,
          style: cssText({ "--ui-jbc-step": entry.round }),
        });
      }
    }
    return list;
  });
  protected readonly matchLabel = computed(
    () =>
      `${this.candidates().length} attempts${this.judge() ? `, judged by ${this.judge()}` : ""}`,
  );
  protected readonly matchStyle = computed(() =>
    this.narrow() ? "" : cssText({ height: `${num(this.geometry().height)}px` }),
  );
  protected readonly panelStyle = computed(() => {
    const height = this.panelHeight();
    return height === undefined ? "" : cssText({ height: `${num(height)}px` });
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.observer?.disconnect());
    afterRenderEffect(() => {
      this.shown();
      const panel = this.panelRef()?.nativeElement;
      if (!panel) return;
      const next = panel.getBoundingClientRect().height;
      if (next !== this.panelHeight()) this.panelHeight.set(next);
    });
  }

  ngAfterViewInit(): void {
    const root = this.hostRef()?.nativeElement;
    if (!root) return;
    const measure = () => {
      const next = root.getBoundingClientRect().width;
      if (next !== this.width()) this.width.set(next);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    this.observer = new ResizeObserver(measure);
    this.observer.observe(root);
  }

  private observer?: ResizeObserver;

  private hasPickListener(): boolean {
    const output: unknown = this.onPick;
    if (typeof output !== "object" || output === null || !("listeners" in output)) return false;
    const listeners = output.listeners;
    return Array.isArray(listeners) && listeners.length > 0;
  }

  private slotOf(
    pair: [Candidate | undefined, Candidate | undefined],
    result: JudgeResult | undefined,
    round: number,
    side: 0 | 1,
  ): SlotView {
    const candidate = pair[side];
    const isWinner = Boolean(result && candidate && result.winner === candidate.id);
    const isLoser = Boolean(result && candidate && result.winner !== candidate.id);
    const isChamp = isWinner && round === this.rounds() - 1;
    return {
      side,
      candidate,
      isWinner,
      isLoser,
      isChamp,
      score: result?.scores?.[side],
      style: isChamp ? cssText({ "--ui-jbc-rounds": this.rounds() }) : undefined,
    };
  }

  private focusKey(key: string | undefined): void {
    if (!key) return;
    this.hostRef()?.nativeElement.querySelector<HTMLElement>(`[data-key="${key}"]`)?.focus();
  }

  protected toggle(key: string): void {
    this.open.update((current) => (current === key ? null : key));
  }

  protected navigate(event: KeyboardEvent, entry: MatchView): void {
    const round = entry.round;
    const index = entry.match;
    if (event.key === "Escape") {
      if (this.open()) {
        event.preventDefault();
        this.open.set(null);
      }
      return;
    }
    if (this.narrow()) {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      const next = this.matches()[entry.flat + (event.key === "ArrowDown" ? 1 : -1)];
      if (!next) return;
      event.preventDefault();
      this.focusKey(next.key);
      return;
    }
    let key: string | undefined;
    if (event.key === "ArrowDown") key = matchKey(round, index + 1);
    else if (event.key === "ArrowUp") key = matchKey(round, index - 1);
    else if (event.key === "ArrowRight" && round + 1 < this.rounds()) {
      key = matchKey(round + 1, Math.floor(index / 2));
    } else if (event.key === "ArrowLeft" && round > 0) key = matchKey(round - 1, index * 2);
    if (!key) return;
    const target = this.hostRef()?.nativeElement.querySelector<HTMLElement>(`[data-key="${key}"]`);
    if (!target) return;
    event.preventDefault();
    target.focus();
  }

  protected pick(): void {
    const champion = this.champion();
    if (champion) this.onPick.emit(champion);
  }
}
