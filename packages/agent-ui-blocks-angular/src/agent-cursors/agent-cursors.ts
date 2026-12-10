import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  TemplateRef,
  afterRenderEffect,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/agent-cursors/agent-cursors.css";
import { cssText } from "../lib/css";

export type CursorKind = "title" | "heading" | "paragraph" | "item" | "code" | "image" | "table";

export interface CursorBlock {
  id: string;
  kind?: CursorKind;
  text?: string;
  width?: number;
  ratio?: number;
  float?: "left" | "right";
  loading?: boolean;
  src?: string;
  alt?: string;
  tone?: "gray" | "blue" | "green" | "amber";
  rows?: CursorBlock[][];
  addRow?: boolean;
}

export interface CursorAgent {
  id: string;
  name: string;
  color?: string;
  avatar?: TemplateRef<unknown>;
  tint?: string;
  cost?: number;
}

export interface CursorState {
  block: string;
  at?: number;
  in?: string;
  select?: number;
  point?: string;
  doing?: string;
  typing?: boolean;
  press?: boolean;
}

export interface CursorComment {
  id: string;
  agent: string;
  block: string;
  at?: number;
  x?: number;
  y?: number;
  text: string;
  open?: boolean;
}

export interface CursorSuggestion {
  id: string;
  agent: string;
  block: string;
  at: number;
  remove?: number;
  insert?: string;
  note?: string;
}

export interface AgentCursorsProps {
  agents: CursorAgent[];
  blocks: CursorBlock[];
  cursors?: Record<string, CursorState | null>;
  comments?: CursorComment[];
  onResolveComment?: (comment: CursorComment) => void;
  onReply?: (comment: CursorComment, text: string) => void;
  height?: number;
  tabs?: { id: string; label: string }[];
  tab?: string;
  onTabChange?: (id: string) => void;
  renderCost?: (cost: number) => string;
  suggestions?: CursorSuggestion[];
  onAccept?: (suggestion: CursorSuggestion) => void;
  onReject?: (suggestion: CursorSuggestion) => void;
  onAcceptAll?: () => void;
  following?: string | null;
  onFollowingChange?: (id: string | null) => void;
  title?: string;
  className?: string;
}

const NO_COMMENTS: CursorComment[] = [];
const NO_SUGGESTIONS: CursorSuggestion[] = [];
const NO_CURSORS: Record<string, CursorState | null> = {};
const PIN_WIDTH = 248;
const DRAWER_WIDTH = 260;

type Rect = { x: number; y: number; w: number; h: number };

interface Layout {
  cursors: Record<string, Rect>;
  marks: { key: string; rect: Rect; color: string; dim: boolean }[];
  pins: Record<string, { x: number; y: number; up: boolean }>;
  drawerPositions: Record<string, { x: number; y: number }>;
}

const EMPTY_LAYOUT: Layout = { cursors: {}, marks: [], pins: {}, drawerPositions: {} };

function dollars(amount: number): string {
  if (amount <= 0) return "$0";
  return `$${amount.toFixed(2)}`;
}

function bitsOf(seed: string): boolean[] {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return Array.from({ length: 9 }, (_, bit) => ((hash >>> bit) & 1) === 1);
}

type Segment = { node: Text; start: number; end: number };

function segmentsOf(root: HTMLElement): Segment[] {
  const out: Segment[] = [];
  let cursor = 0;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!(node instanceof Text)) continue;
    const text = node;
    const parent = text.parentElement;
    if (parent?.closest(".ui-acuc__ins")) continue;
    const length = text.data.length;
    // Whitespace-only nodes are template indentation, not part of the block text, so they
    // must not advance the offset the cursor anchors are measured against.
    if (!length || !/\S/.test(text.data)) continue;
    out.push({ node: text, start: cursor, end: cursor + length });
    cursor += length;
  }
  return out;
}

function nodeAt(segments: Segment[], offset: number): { node: Text; offset: number } | null {
  for (const segment of segments) {
    if (offset >= segment.start && offset <= segment.end)
      return {
        node: segment.node,
        offset: Math.min(segment.node.data.length, offset - segment.start),
      };
  }
  const last = segments.at(-1);
  return last ? { node: last.node, offset: last.node.data.length } : null;
}

function rectBetween(root: HTMLElement, from: number, to: number): Rect | null {
  const segments = segmentsOf(root);
  const left = nodeAt(segments, from);
  const right = nodeAt(segments, to);
  if (!left || !right) return null;
  const range = document.createRange();
  range.setStart(left.node, left.offset);
  range.setEnd(right.node, right.offset);
  if (typeof range.getBoundingClientRect !== "function") return null;
  const box = range.getBoundingClientRect();
  if (!box.width && !box.height) return null;
  return { x: box.left, y: box.top, w: box.width, h: box.height };
}

/** Writes one suggestion into the text it points at and moves the others in that block along. */
export function acceptSuggestion(
  blocks: CursorBlock[],
  suggestions: CursorSuggestion[],
  id: string,
): { blocks: CursorBlock[]; suggestions: CursorSuggestion[] } {
  const target = suggestions.find((entry) => entry.id === id);
  if (!target) return { blocks, suggestions };
  const grow = (target.insert ?? "").length - (target.remove ?? 0);
  return {
    blocks: blocks.map((block) => {
      if (block.id !== target.block || block.text === undefined) return block;
      const head = block.text.slice(0, target.at);
      const tail = block.text.slice(target.at + (target.remove ?? 0));
      return { ...block, text: head + (target.insert ?? "") + tail };
    }),
    suggestions: suggestions
      .filter((entry) => entry.id !== id)
      .map((entry) =>
        entry.block === target.block && entry.at >= target.at + (target.remove ?? 0)
          ? Object.assign({}, entry, { at: Math.max(target.at, entry.at + grow) })
          : entry,
      ),
  };
}

interface TextPiece {
  kind: "text";
  key: string;
  text: string;
}

interface EditPiece {
  kind: "del" | "ins";
  key: string;
  id: string;
  text: string;
  color: string;
  label: string;
}

type Piece = TextPiece | EditPiece;

interface TextBlockEntry {
  kind: "block";
  block: CursorBlock;
}

interface ListEntry {
  kind: "list";
  items: CursorBlock[];
}

type BodyEntry = TextBlockEntry | ListEntry;

interface MarkCell {
  on: boolean;
  x: number;
  y: number;
}

@Component({
  selector: "dz-agent-cursors",
  imports: [NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      [attr.class]="rootClass()"
      [attr.data-fade]="height() !== undefined ? '' : null"
      [attr.style]="rootStyle()"
    >
      <div class="ui-acuc__stage">
        @if (tabs()?.length) {
          <div
            role="tablist"
            aria-label="Documents"
            class="ui-acuc__tabs"
            (keydown)="onTabsKey($event)"
          >
            @for (entry of tabs(); track entry.id) {
              <button
                type="button"
                role="tab"
                [attr.aria-selected]="activeTab() === entry.id"
                [attr.data-selected]="activeTab() === entry.id ? '' : null"
                [attr.tabindex]="activeTab() === entry.id ? 0 : -1"
                class="ui-acuc__tab"
                (click)="selectTab(entry.id)"
              >
                {{ entry.label }}
              </button>
            }
          </div>
        }
        <div #sheet class="ui-acuc__sheet">
          <div class="ui-acuc__paper" aria-hidden="true"></div>
          <div class="ui-acuc__bar">
            <span class="ui-acuc__doc" aria-hidden="true">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
                <path
                  d="M6 3h8l4 4v14H6z"
                  stroke="currentColor"
                  stroke-width="1.6"
                  stroke-linejoin="round"
                />
                <path
                  d="M14 3v4h4"
                  stroke="currentColor"
                  stroke-width="1.6"
                  stroke-linejoin="round"
                />
              </svg>
            </span>
            <span class="ui-acuc__title">{{ title() }}</span>
            <span class="ui-acuc__sum">
              {{
                suggestions().length === 1 ? "1 suggestion" : suggestions().length + " suggestions"
              }}
              <span class="ui-acuc__spent" [attr.data-zero]="total() <= 0 ? '' : null">
                {{ costOf(total()) }}
              </span>
            </span>
            @if (suggestions().length > 1) {
              <button type="button" class="ui-acuc__all" (click)="onAcceptAll.emit()">
                Accept all
              </button>
            }
            <span class="ui-acuc__people">
              @for (agent of agents(); track agent.id; let index = $index) {
                <button
                  type="button"
                  class="ui-acuc__face"
                  [attr.aria-pressed]="followed() === agent.id"
                  [attr.aria-label]="faceLabel(agent)"
                  [attr.data-here]="followedHere(agent.id) ? '' : null"
                  [attr.style]="faceStyle(agent, index)"
                  (click)="toggleFollow(agent.id)"
                  (keydown)="onFaceKey($event, agent.id)"
                >
                  @if (agent.avatar) {
                    <span class="ui-acuc__face-mark">
                      <ng-container *ngTemplateOutlet="agent.avatar" />
                    </span>
                  } @else {
                    <span class="ui-acuc__face-initial">{{ agent.name.slice(0, 1) }}</span>
                  }
                  <span class="ui-acuc__face-tip" role="presentation">
                    <b>{{ agent.name }}</b>
                    <span>{{ tipText(agent) }}</span>
                  </span>
                </button>
              }
              @if (agents().length > 4) {
                <span class="ui-acuc__face ui-acuc__face-more">{{
                  "+" + (agents().length - 4)
                }}</span>
              }
            </span>
          </div>
          <div class="ui-acuc__text">
            @for (entry of body(); track bodyKey(entry)) {
              @if (entry.kind === "list") {
                <ul class="ui-acuc__list">
                  @for (item of entry.items; track item.id) {
                    <li class="ui-acuc__block ui-acuc__block--item" [attr.data-dz-block]="item.id">
                      <ng-container *ngTemplateOutlet="piecesTpl; context: { block: item }" />
                    </li>
                  }
                </ul>
              } @else {
                @switch (entry.block.kind) {
                  @case ("image") {
                    <figure
                      class="ui-acuc__figure"
                      [attr.data-float]="entry.block.float"
                      [attr.style]="figureStyle(entry.block)"
                      [attr.data-dz-block]="entry.block.id"
                    >
                      <div
                        class="ui-acuc__img"
                        [attr.data-held]="imageHeld(entry.block) ? '' : null"
                        [attr.style]="imageStyle(entry.block)"
                      >
                        @if (entry.block.loading) {
                          <span class="ui-acuc__shimmer"></span>
                        }
                        @if (entry.block.src) {
                          <img [src]="entry.block.src" [attr.alt]="entry.block.alt ?? ''" />
                        }
                        @if (imageHeld(entry.block)) {
                          @for (at of corners; track at) {
                            <span
                              class="ui-acuc__handle"
                              [attr.data-at]="at"
                              aria-hidden="true"
                            ></span>
                          }
                          <span class="ui-acuc__size">{{ imagePercent(entry.block) }}%</span>
                        }
                      </div>
                      @if (entry.block.text) {
                        <figcaption class="ui-acuc__caption">{{ entry.block.text }}</figcaption>
                      }
                    </figure>
                  }
                  @case ("table") {
                    <div class="ui-acuc__table-card" [attr.data-dz-block]="entry.block.id">
                      <table class="ui-acuc__table">
                        @if (headOf(entry.block).length) {
                          <thead>
                            <tr>
                              @for (cell of headOf(entry.block); track cell.id) {
                                <th scope="col">{{ cell.text }}</th>
                              }
                            </tr>
                          </thead>
                        }
                        <tbody>
                          @for (row of restOf(entry.block); track rowKey(row)) {
                            <tr>
                              @for (cell of row; track cell.id) {
                                <td>
                                  @if (cell.tone) {
                                    <span class="ui-acuc__pill" [attr.data-tone]="cell.tone">{{
                                      cell.text
                                    }}</span>
                                  } @else {
                                    {{ cell.text }}
                                  }
                                </td>
                              }
                            </tr>
                          }
                        </tbody>
                        @if (entry.block.addRow) {
                          <tfoot>
                            <tr>
                              <td [attr.colspan]="addColSpan(entry.block)" aria-label="Add row">
                                <span
                                  class="ui-acuc__add"
                                  [attr.data-block]="entry.block.id + ':add'"
                                  [attr.data-hover]="addHover(entry.block) ? '' : null"
                                  [attr.data-pressed]="addPressed(entry.block) ? '' : null"
                                >
                                  <svg
                                    width="14"
                                    height="14"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    stroke-width="2"
                                    stroke-linecap="round"
                                    aria-hidden="true"
                                  >
                                    <path d="M12 5v14M5 12h14" />
                                  </svg>
                                  <span data-from="0">Add row</span>
                                </span>
                              </td>
                            </tr>
                          </tfoot>
                        }
                      </table>
                    </div>
                  }
                  @case ("code") {
                    <pre
                      class="ui-acuc__code"
                    ><code class="ui-acuc__block" [attr.data-dz-block]="entry.block.id"><ng-container *ngTemplateOutlet="piecesTpl; context: { block: entry.block }" /></code></pre>
                  }
                  @case ("title") {
                    <h1
                      class="ui-acuc__block ui-acuc__block--title"
                      [attr.data-dz-block]="entry.block.id"
                    >
                      <ng-container
                        *ngTemplateOutlet="piecesTpl; context: { block: entry.block }"
                      />
                    </h1>
                  }
                  @case ("heading") {
                    <h2
                      class="ui-acuc__block ui-acuc__block--heading"
                      [attr.data-dz-block]="entry.block.id"
                    >
                      <ng-container
                        *ngTemplateOutlet="piecesTpl; context: { block: entry.block }"
                      />
                    </h2>
                  }
                  @default {
                    <p class="ui-acuc__block" [attr.data-dz-block]="entry.block.id">
                      <ng-container
                        *ngTemplateOutlet="piecesTpl; context: { block: entry.block }"
                      />
                    </p>
                  }
                }
              }
            }
          </div>
          <div class="ui-acuc__marks" aria-hidden="true">
            @for (mark of layout().marks; track mark.key) {
              <span
                class="ui-acuc__mark"
                [attr.data-dim]="mark.dim ? '' : null"
                [attr.style]="markStyle(mark)"
              ></span>
            }
          </div>
          <div class="ui-acuc__notes">
            @for (comment of comments(); track comment.id) {
              <span
                class="ui-acuc__pin"
                [attr.data-dz-pin]="comment.id"
                [attr.data-open]="pinOpen(comment) ? '' : null"
                [attr.data-up]="layout().pins[comment.id]?.up ? '' : null"
                [attr.style]="pinStyle(comment)"
                (keydown)="onPinKey($event)"
              >
                <span class="ui-acuc__pin-box">
                  <span class="ui-acuc__pin-mark" aria-hidden="true">
                    <ng-container *ngTemplateOutlet="markTpl; context: { seed: comment.agent }" />
                  </span>
                  <button
                    type="button"
                    class="ui-acuc__pin-hit"
                    [attr.aria-label]="commentLabel(comment)"
                    [attr.aria-expanded]="pinOpen(comment)"
                    (click)="togglePin(comment)"
                  ></button>
                  <span class="ui-acuc__pin-body">
                    <span class="ui-acuc__note-head">
                      <ng-container *ngTemplateOutlet="markTpl; context: { seed: comment.agent }" />
                      <b>{{ agentName(comment.agent) ?? "An agent" }}</b>
                      <span>now</span>
                    </span>
                    <p class="ui-acuc__note-text">{{ comment.text }}</p>
                    <span class="ui-acuc__pin-actions">
                      <input
                        class="ui-acuc__reply"
                        placeholder="Reply…"
                        [value]="replyValue(comment)"
                        (focus)="openPin.set(comment.id)"
                        (input)="onReplyInput($event)"
                        (keydown)="onReplyKey($event, comment)"
                      />
                      <button
                        type="button"
                        class="ui-acuc__resolve"
                        aria-label="Resolve comment"
                        (click)="onResolveComment.emit(comment)"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                          <path
                            d="M5 13l4 4L19 7"
                            stroke="currentColor"
                            stroke-width="2.2"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                          />
                        </svg>
                      </button>
                    </span>
                  </span>
                </span>
              </span>
            }
          </div>
          <div class="ui-acuc__cursors" aria-hidden="true">
            @for (agent of agents(); track agent.id) {
              @if (cursorState(agent.id); as state) {
                @if (cursorSpot(agent.id); as spot) {
                  <span class="ui-acuc__cursor-in" [attr.style]="cursorInStyle(agent)">
                    <span
                      class="ui-acuc__cursor"
                      [attr.data-typing]="state.typing ? '' : null"
                      [attr.data-free]="state.point ? '' : null"
                      [attr.data-in-note]="state.in ? '' : null"
                      [attr.data-dim]="followed() !== null && followed() !== agent.id ? '' : null"
                      [attr.style]="cursorStyle(agent, spot)"
                    >
                      <span class="ui-acuc__caret"></span>
                      <svg class="ui-acuc__arrow" viewBox="0 0 19 23" aria-hidden="true">
                        <path
                          d="M2.2 1.4c-.9-.4-1.8.5-1.4 1.4l4.9 17.4c.4 1.4 2.3 1.5 2.9.2l2.4-5.3 5.8-1.4c1.4-.3 1.7-2.2.4-2.9z"
                        />
                      </svg>
                      <span class="ui-acuc__flag">
                        <span class="ui-acuc__flag-row">
                          <span class="ui-acuc__flag-name">{{ agent.name }}</span>
                          <span class="ui-acuc__flag-tags">
                            @if ((agent.cost ?? 0) > 0) {
                              <span class="ui-acuc__flag-tag">{{ costOf(agent.cost ?? 0) }}</span>
                            }
                          </span>
                        </span>
                        @if (state.doing) {
                          <span class="ui-acuc__flag-doing" data-on="">
                            <span>{{ state.doing }}</span>
                          </span>
                        } @else {
                          <span class="ui-acuc__flag-doing">
                            <span></span>
                          </span>
                        }
                      </span>
                    </span>
                  </span>
                }
              }
            }
          </div>
          @if (openEdit(); as edit) {
            <div
              class="ui-acuc__pop"
              role="dialog"
              [attr.aria-label]="(agentName(edit.agent) ?? 'An agent') + ' suggestion'"
              [attr.style]="drawerStyle(edit)"
              (keydown)="onDrawerKey($event)"
            >
              <span class="ui-acuc__pop-head">
                <span class="ui-acuc__pop-mark">
                  <ng-container *ngTemplateOutlet="markTpl; context: { seed: edit.agent }" />
                </span>
                <b>{{ agentName(edit.agent) ?? "An agent" }}</b>
                <span>{{ edit.remove ? "suggests a change" : "suggests adding" }}</span>
              </span>
              @if (edit.note) {
                <p class="ui-acuc__pop-note">{{ edit.note }}</p>
              }
              <span class="ui-acuc__pop-actions">
                <button type="button" class="ui-acuc__btn" (click)="reject(edit)">Reject</button>
                <button
                  #acceptBtn
                  type="button"
                  class="ui-acuc__btn ui-acuc__btn--primary"
                  (click)="accept(edit)"
                >
                  Accept
                </button>
              </span>
            </div>
          }
          <div class="ui-acuc__shade" aria-hidden="true">
            <span></span>
          </div>
        </div>
      </div>
      <div class="ui-acuc__live" aria-live="polite">{{ liveWord() }}</div>
    </div>

    <ng-template #markTpl let-seed="seed">
      <svg viewBox="0 0 3 3" aria-hidden="true">
        @for (cell of markCells(seed); track $index) {
          @if (cell.on) {
            <rect
              [attr.x]="cell.x"
              [attr.y]="cell.y"
              width="0.76"
              height="0.76"
              rx="0.18"
              fill="currentColor"
            />
          }
        }
      </svg>
    </ng-template>

    <ng-template #piecesTpl let-block="block">
      @for (piece of pieces(block); track piece.key) {
        @if (piece.kind === "text") {
          <ng-container>{{ piece.text }}</ng-container>
        } @else {
          <span
            [attr.class]="piece.kind === 'del' ? 'ui-acuc__del' : 'ui-acuc__ins'"
            [attr.style]="chipStyle(piece.color)"
            role="button"
            tabindex="0"
            [attr.aria-label]="piece.label"
            aria-haspopup="dialog"
            [attr.data-open]="openSuggestion() === piece.id ? '' : null"
            [attr.data-dz-anchor]="piece.id"
            (click)="openChip(piece.id)"
            (keydown)="onChipKey($event, piece.id)"
            >{{ piece.text }}</span
          >
        }
      }
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgentCursors {
  private readonly sheetRef = viewChild<ElementRef<HTMLDivElement>>("sheet");
  private readonly acceptBtn = viewChild<ElementRef<HTMLButtonElement>>("acceptBtn");

  readonly agents = input.required<CursorAgent[]>();
  readonly blocks = input.required<CursorBlock[]>();
  readonly comments = input<CursorComment[]>(NO_COMMENTS);
  readonly cursors = input<Record<string, CursorState | null>>(NO_CURSORS);
  readonly height = input<number>();
  readonly tabs = input<{ id: string; label: string }[]>();
  readonly tab = input<string>();
  readonly suggestions = input<CursorSuggestion[]>(NO_SUGGESTIONS);
  readonly following = input<string | null>();
  readonly title = input("Untitled");
  readonly renderCost = input<(cost: number) => string>(dollars);
  readonly className = input("");

  readonly onResolveComment = output<CursorComment>();
  readonly onReply = output<{ comment: CursorComment; text: string }>();
  readonly onAccept = output<CursorSuggestion>();
  readonly onReject = output<CursorSuggestion>();
  readonly onAcceptAll = output<void>();
  readonly onFollowingChange = output<string | null>();
  readonly onTabChange = output<string>();

  protected readonly ownTab = signal<string | undefined>(undefined);
  protected readonly ownFollow = signal<string | null>(null);
  protected readonly openSuggestion = signal<string | null>(null);
  protected readonly openPin = signal<string | null>(null);
  protected readonly reply = signal("");
  protected readonly layout = signal<Layout>(EMPTY_LAYOUT);
  protected readonly liveWord = signal("");
  protected readonly corners = ["tl", "tr", "bl", "br"] as const;

  private announced: Set<string> | null = null;
  private lastLayoutKey = "";
  private focusedFor: string | null = null;

  protected readonly activeTab = computed(
    () => this.tab() ?? this.ownTab() ?? this.tabs()?.[0]?.id,
  );

  protected readonly followed = computed(() =>
    this.following() === undefined ? this.ownFollow() : this.following(),
  );

  protected readonly rootClass = computed(() => cn("ui-acuc", this.className()));

  protected readonly rootStyle = computed(() =>
    this.height() === undefined ? "" : cssText({ "--ui-acuc-height": `${this.height()}px` }),
  );

  protected readonly editsByBlock = computed(() => {
    const map = new Map<string, CursorSuggestion[]>();
    for (const edit of this.suggestions()) {
      const list = map.get(edit.block);
      if (list) list.push(edit);
      else map.set(edit.block, [edit]);
    }
    return map;
  });

  protected readonly holders = computed(() => {
    const map = new Map<string, string>();
    for (const [agentId, state] of Object.entries(this.cursors())) {
      if (state?.point) map.set(state.point, agentId);
    }
    return map;
  });

  protected readonly total = computed(() =>
    this.agents().reduce((sum, agent) => sum + (agent.cost ?? 0), 0),
  );

  protected readonly openEdit = computed(
    () => this.suggestions().find((edit) => edit.id === this.openSuggestion()) ?? null,
  );

  protected readonly body = computed<BodyEntry[]>(() => {
    const out: BodyEntry[] = [];
    let items: CursorBlock[] = [];
    for (const block of this.blocks()) {
      if (block.kind === "item") {
        items.push(block);
        continue;
      }
      if (items.length) {
        out.push({ kind: "list", items });
        items = [];
      }
      out.push({ kind: "block", block });
    }
    if (items.length) out.push({ kind: "list", items });
    return out;
  });

  constructor() {
    afterRenderEffect(() => {
      this.blocks();
      this.comments();
      this.suggestions();
      this.cursors();
      this.followed();
      this.height();
      this.activeTab();
      this.agents();
      untracked(() => this.measure());
    });

    afterRenderEffect(() => {
      const id = this.openSuggestion();
      if (!id) {
        this.focusedFor = null;
        return;
      }
      const button = this.acceptBtn()?.nativeElement;
      if (button && this.focusedFor !== id) {
        this.focusedFor = id;
        button.focus();
      }
    });

    effect((onCleanup) => {
      const sheet = this.sheetRef()?.nativeElement;
      if (!sheet || typeof ResizeObserver === "undefined") return undefined;
      const observer = new ResizeObserver(() => this.measure());
      observer.observe(sheet);
      onCleanup(() => observer.disconnect());
    });

    effect(() => {
      const ids = new Set([
        ...this.suggestions().map((suggestion) => suggestion.id),
        ...this.comments().map((comment) => comment.id),
      ]);
      if (this.announced) {
        const nextSuggestion = this.suggestions().find((entry) => !this.announced?.has(entry.id));
        const nextComment = this.comments().find((entry) => !this.announced?.has(entry.id));
        if (nextSuggestion) {
          const name = this.agentName(nextSuggestion.agent);
          if (name) {
            this.liveWord.set(
              `${name} suggests a change${nextSuggestion.note ? `: ${nextSuggestion.note}` : ""}`,
            );
          }
        } else if (nextComment) {
          const name = this.agentName(nextComment.agent);
          if (name) this.liveWord.set(`${name} is writing a comment`);
        }
      }
      this.announced = ids;
    });
  }

  private agentOf(id: string | undefined): CursorAgent | undefined {
    return id === undefined ? undefined : this.agents().find((entry) => entry.id === id);
  }

  protected agentName(id: string): string | undefined {
    return this.agentOf(id)?.name;
  }

  protected costOf(amount: number): string {
    return this.renderCost()(amount);
  }

  protected selectTab(id: string): void {
    if (id === null) return;
    this.ownTab.set(id);
    this.onTabChange.emit(id);
  }

  protected onTabsKey(event: Event): void {
    const keyboard = event as KeyboardEvent;
    if (
      keyboard.defaultPrevented ||
      keyboard.altKey ||
      keyboard.ctrlKey ||
      keyboard.metaKey ||
      keyboard.shiftKey
    ) {
      return;
    }
    const key = keyboard.key;
    if (key !== "ArrowLeft" && key !== "ArrowRight" && key !== "Home" && key !== "End") return;
    const list = keyboard.currentTarget as HTMLElement | null;
    const buttons = Array.from(list?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? []);
    const current = buttons.indexOf(keyboard.target as HTMLButtonElement);
    if (current === -1) return;
    event.preventDefault();
    const next =
      key === "Home"
        ? 0
        : key === "End"
          ? buttons.length - 1
          : key === "ArrowLeft"
            ? (current - 1 + buttons.length) % buttons.length
            : (current + 1) % buttons.length;
    const target = buttons[next];
    if (!target) return;
    target.focus();
    const entry = this.tabs()?.[next];
    if (entry) this.selectTab(entry.id);
  }

  protected toggleFollow(id: string): void {
    const next = this.followed() === id ? null : id;
    if (this.following() === undefined) this.ownFollow.set(next);
    this.onFollowingChange.emit(next);
  }

  protected followedHere(agentId: string): boolean {
    const state = this.cursors()[agentId];
    return Boolean(state && state.block === this.activeTab());
  }

  protected faceLabel(agent: CursorAgent): string {
    return `${agent.name}, ${this.cursors()[agent.id]?.doing ?? "looking on"}`;
  }

  protected tipText(agent: CursorAgent): string {
    const state = this.cursors()[agent.id];
    const cost = agent.cost ?? 0;
    return cost > 0
      ? `${state?.doing ?? "Looking on"} · ${this.costOf(cost)}`
      : (state?.doing ?? "Looking on");
  }

  protected faceStyle(agent: CursorAgent, index: number): string {
    return cssText({
      "--ui-acuc-c": agent.color ?? "var(--ui-acuc-agent)",
      "--ui-acuc-tint":
        agent.tint ??
        `color-mix(in srgb, ${agent.color ?? "var(--ui-acuc-agent)"} 16%, var(--ui-acuc-card))`,
      zIndex: index + 1,
    });
  }

  protected onFaceKey(event: Event, id: string): void {
    const key = (event as KeyboardEvent).key;
    if (key !== "Enter" && key !== " ") return;
    event.preventDefault();
    this.toggleFollow(id);
  }

  protected cursorState(agentId: string): CursorState | undefined {
    return this.cursors()[agentId] ?? undefined;
  }

  protected cursorSpot(agentId: string): Rect | undefined {
    return this.layout().cursors[agentId];
  }

  protected cursorInStyle(agent: CursorAgent): string {
    return cssText({ "--ui-acuc-c": agent.color ?? "var(--ui-acuc-agent)" });
  }

  protected cursorStyle(agent: CursorAgent, spot: Rect): string {
    const dim = this.followed() !== null && this.followed() !== agent.id;
    return cssText({
      transform: `translate(${spot.x}px, ${spot.y}px)`,
      "--ui-acuc-h": `${spot.h}px`,
      "--ui-acuc-c": agent.color ?? "var(--ui-acuc-agent)",
      zIndex: dim ? 1 : 2,
    });
  }

  protected markStyle(mark: Layout["marks"][number]): string {
    return cssText({
      left: `${mark.rect.x}px`,
      top: `${mark.rect.y}px`,
      width: `${mark.rect.w}px`,
      height: `${mark.rect.h}px`,
      "--ui-acuc-c": mark.color,
    });
  }

  protected pinStyle(comment: CursorComment): string {
    const spot = this.layout().pins[comment.id];
    return cssText({
      left: `${spot?.x ?? 0}px`,
      top: `${spot?.y ?? 0}px`,
      "--ui-acuc-c": this.agentOf(comment.agent)?.color ?? "var(--ui-acuc-agent)",
      "--ui-acuc-pin-x": "0px",
    });
  }

  protected pinOpen(comment: CursorComment): boolean {
    return comment.open === true || this.openPin() === comment.id;
  }

  protected commentLabel(comment: CursorComment): string {
    return `${this.agentName(comment.agent) ?? "An agent"} commented: ${comment.text}`;
  }

  protected togglePin(comment: CursorComment): void {
    const open = this.pinOpen(comment);
    this.openPin.set(open && !comment.open ? null : comment.id);
  }

  protected replyValue(comment: CursorComment): string {
    return this.openPin() === comment.id ? this.reply() : "";
  }

  protected onReplyInput(event: Event): void {
    this.reply.set((event.target as HTMLInputElement).value);
  }

  protected onReplyKey(event: Event, comment: CursorComment): void {
    const keyboard = event as KeyboardEvent;
    if (keyboard.key !== "Enter") return;
    event.preventDefault();
    const text = this.reply().trim();
    if (!text) return;
    this.onReply.emit({ comment, text });
    this.reply.set("");
  }

  protected onPinKey(event: Event): void {
    if ((event as KeyboardEvent).key !== "Escape") return;
    this.openPin.set(null);
    this.reply.set("");
  }

  protected openChip(id: string): void {
    this.openSuggestion.set(id);
  }

  protected onChipKey(event: Event, id: string): void {
    const key = (event as KeyboardEvent).key;
    if (key !== "Enter" && key !== " ") return;
    event.preventDefault();
    this.openSuggestion.set(id);
  }

  protected chipStyle(color: string): string {
    return cssText({ "--ui-acuc-c": color });
  }

  protected onDrawerKey(event: Event): void {
    if ((event as KeyboardEvent).key !== "Escape") return;
    event.preventDefault();
    this.closeDrawer();
  }

  private closeDrawer(): void {
    const id = this.openSuggestion();
    this.openSuggestion.set(null);
    if (id) this.anchorElement(id)?.focus();
  }

  protected accept(edit: CursorSuggestion): void {
    this.onAccept.emit(edit);
    this.openSuggestion.set(null);
  }

  protected reject(edit: CursorSuggestion): void {
    this.onReject.emit(edit);
    this.openSuggestion.set(null);
  }

  protected drawerStyle(edit: CursorSuggestion): string {
    const spot = this.layout().drawerPositions[edit.id];
    return cssText({
      left: `${spot?.x ?? 0}px`,
      top: `${spot?.y ?? 0}px`,
    });
  }

  protected bodyKey(entry: BodyEntry): string {
    return entry.kind === "list" ? (entry.items[0]?.id ?? "list") : entry.block.id;
  }

  protected markCells(seed: string): MarkCell[] {
    return bitsOf(seed).map((on, index) => ({
      on,
      x: (index % 3) + 0.12,
      y: Math.floor(index / 3) + 0.12,
    }));
  }

  protected pieces(block: CursorBlock): Piece[] {
    const edits = [...(this.editsByBlock().get(block.id) ?? [])].toSorted(
      (left, right) => left.at - right.at,
    );
    const text = block.text ?? "";
    if (!edits.length) return [{ kind: "text", key: "text", text }];
    const out: Piece[] = [];
    let cursor = 0;
    for (const edit of edits) {
      const from = Math.min(text.length, Math.max(cursor, edit.at));
      if (from > cursor) {
        out.push({ kind: "text", key: `text-${cursor}`, text: text.slice(cursor, from) });
      }
      const agent = this.agentOf(edit.agent);
      const color = agent?.color ?? "var(--ui-acuc-agent)";
      const label = `${agent?.name ?? "An agent"} suggests ${edit.remove ? "removing" : "adding"}: ${
        edit.insert ?? text.slice(edit.at, edit.at + (edit.remove ?? 0))
      }`;
      if (edit.remove) {
        out.push({
          kind: "del",
          key: `del-${edit.id}`,
          id: edit.id,
          text: text.slice(edit.at, edit.at + (edit.remove ?? 0)),
          color,
          label,
        });
      }
      if ((edit.insert ?? "").length > 0) {
        out.push({
          kind: "ins",
          key: `ins-${edit.id}`,
          id: edit.id,
          text: edit.insert!,
          color,
          label,
        });
      }
      cursor = Math.min(text.length, from + (edit.remove ?? 0));
    }
    if (cursor < text.length) {
      out.push({ kind: "text", key: `text-${cursor}`, text: text.slice(cursor) });
    }
    return out;
  }

  protected headOf(block: CursorBlock): CursorBlock[] {
    return block.rows?.[0] ?? [];
  }

  protected restOf(block: CursorBlock): CursorBlock[][] {
    return (block.rows ?? []).slice(1);
  }

  protected addColSpan(block: CursorBlock): number {
    return Math.max(this.headOf(block).length, 1);
  }

  protected rowKey(row: CursorBlock[]): string {
    return row[0]?.id ?? row.map((cell) => cell.id).join("-");
  }

  protected addHover(block: CursorBlock): boolean {
    return Object.values(this.cursors()).some((state) => state?.block === `${block.id}:add`);
  }

  protected addPressed(block: CursorBlock): boolean {
    return Object.values(this.cursors()).some(
      (state) => state?.block === `${block.id}:add` && state.press,
    );
  }

  protected imageHeld(block: CursorBlock): boolean {
    const holder = this.holders().get(block.id);
    if (!holder) return false;
    return Boolean(this.cursors()[holder]?.point);
  }

  protected imagePercent(block: CursorBlock): number {
    return Math.round((block.width ?? 0.5) * 100);
  }

  protected figureStyle(block: CursorBlock): string {
    return cssText({
      width: block.float ? `${this.imagePercent(block)}%` : "100%",
    });
  }

  protected imageStyle(block: CursorBlock): string {
    const holder = this.holders().get(block.id);
    return cssText({
      aspectRatio: String(block.ratio ?? 1.5),
      "--ui-acuc-c": this.agentOf(holder)?.color ?? "var(--ui-acuc-agent)",
    });
  }

  private anchorElement(id: string): HTMLElement | null {
    return (
      this.sheetRef()?.nativeElement.querySelector<HTMLElement>(`[data-dz-anchor="${id}"]`) ?? null
    );
  }

  private measure(): void {
    const sheet = this.sheetRef()?.nativeElement;
    if (!sheet) return;
    const origin = sheet.getBoundingClientRect();
    const rebase = (rect: Rect): Rect => ({
      x: rect.x - origin.left,
      y: rect.y - origin.top,
      w: rect.w,
      h: rect.h,
    });
    const blockNodes = new Map<string, HTMLElement>();
    for (const node of sheet.querySelectorAll<HTMLElement>("[data-dz-block]")) {
      const id = node.dataset["dzBlock"];
      if (id) blockNodes.set(id, node);
    }
    const anchorNodes = new Map<string, HTMLElement>();
    for (const node of sheet.querySelectorAll<HTMLElement>("[data-dz-anchor]")) {
      const id = node.dataset["dzAnchor"];
      if (id) anchorNodes.set(id, node);
    }
    const next: Layout = { cursors: {}, marks: [], pins: {}, drawerPositions: {} };

    for (const suggestion of this.suggestions()) {
      const node = anchorNodes.get(suggestion.id);
      if (!node) continue;
      const box = node.getBoundingClientRect();
      const rect = rebase({ x: box.left, y: box.top, w: box.width, h: box.height });
      next.drawerPositions[suggestion.id] = {
        x: Math.max(4, Math.min(rect.x, origin.width - DRAWER_WIDTH - 4)),
        y: rect.y + Math.max(18, rect.h) + 10,
      };
    }

    for (const comment of this.comments()) {
      const block = blockNodes.get(comment.block);
      if (!block) continue;
      const base = comment.at === undefined ? null : rectBetween(block, comment.at, comment.at + 1);
      const blockBox = block.getBoundingClientRect();
      const x = base
        ? rebase(base).x
        : blockBox.left - origin.left + (comment.x ?? 0.5) * blockBox.width;
      const y = base ? rebase(base).y : blockBox.top - origin.top + (comment.y ?? 0);
      next.pins[comment.id] = {
        x: Math.max(12, x),
        y,
        up: y + (comment.open ? PIN_WIDTH : 30) - 12 > 320 + (this.height() ?? 0) / 2 && y < 180,
      };
    }

    for (const [agentId, state] of Object.entries(this.cursors())) {
      if (!state) continue;
      const block = blockNodes.get(state.block);
      if (!block) continue;
      const caret =
        state.in === undefined
          ? rectBetween(block, state.at ?? 0, (state.at ?? 0) + 1)
          : (() => {
              const node = anchorNodes.get(state.in);
              if (!node) return null;
              const box = node.getBoundingClientRect();
              const rect = rebase({ x: box.left, y: box.top, w: box.width, h: box.height });
              const at = state.at ?? 0;
              return rectBetween(block, at, at + 1) ?? { x: rect.x, y: rect.y, w: 0, h: rect.h };
            })();
      if (!caret) continue;
      const point = rebase(caret);
      next.cursors[agentId] = { x: point.x, y: point.y, w: 0, h: Math.max(12, point.h) };
      const select = state.select ?? 0;
      if (select > 0) {
        const range = rectBetween(block, state.at ?? 0, (state.at ?? 0) + select);
        if (range) {
          const rect = rebase(range);
          next.marks.push({
            key: `agent-cursors-${agentId}-select`,
            rect,
            color: this.agentOf(agentId)?.color ?? "var(--ui-acuc-agent)",
            dim:
              this.followed() !== null &&
              this.followed() !== undefined &&
              this.followed() !== agentId,
          });
        }
      }
    }

    const key = JSON.stringify(next);
    if (key === this.lastLayoutKey) return;
    this.lastLayoutKey = key;
    this.layout.set(next);
  }
}
