import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  input,
  output,
  signal,
  viewChild,
  viewChildren,
} from "@angular/core";
import type { OnInit } from "@angular/core";
import { announce } from "@ui-sdk/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/inline-diff/inline-diff.css";

export type DiffSegment =
  | { type: "equal"; text: string }
  | { type: "change"; remove: string; insert: string };

export type DiffDecision = "accepted" | "rejected";

export interface InlineDiffHandle {
  highlight: (index: number | null) => void;
  accept: (index: number) => void;
  reject: (index: number) => void;
  acceptAll: () => void;
  rejectAll: () => void;
  undo: () => void;
  reset: () => void;
}

export interface InlineDiffProps {
  original?: string;
  suggested?: string;
  changes?: DiffSegment[];
  onChange?: (text: string) => void;
  onDone?: (text: string) => void;
  label?: string;
  className?: string;
}

const TOKEN = /\S+\s*/g;

export function diffWords(original: string, suggested: string): DiffSegment[] {
  const left = original.match(TOKEN) ?? [];
  const right = suggested.match(TOKEN) ?? [];
  const rows = left.length;
  const cols = right.length;
  const table: number[][] = Array.from({ length: rows + 1 }, () =>
    Array.from({ length: cols + 1 }, () => 0),
  );

  for (let row = rows - 1; row >= 0; row -= 1) {
    for (let column = cols - 1; column >= 0; column -= 1) {
      table[row]![column] =
        left[row] === right[column]
          ? (table[row + 1]?.[column + 1] ?? 0) + 1
          : Math.max(table[row + 1]?.[column] ?? 0, table[row]?.[column + 1] ?? 0);
    }
  }

  const segments: DiffSegment[] = [];
  let remove = "";
  let insert = "";

  const flush = () => {
    if (remove.length > 0 || insert.length > 0) {
      segments.push({ type: "change", remove, insert });
      remove = "";
      insert = "";
    }
  };

  const equal = (text: string) => {
    flush();
    const last = segments.at(-1);
    if (last?.type === "equal") last.text += text;
    else segments.push({ type: "equal", text });
  };

  let row = 0;
  let column = 0;
  while (row < rows && column < cols) {
    if (left[row] === right[column]) {
      equal(left[row] ?? "");
      row += 1;
      column += 1;
    } else if ((table[row + 1]?.[column] ?? 0) >= (table[row]?.[column + 1] ?? 0)) {
      remove += left[row] ?? "";
      row += 1;
    } else {
      insert += right[column] ?? "";
      column += 1;
    }
  }
  while (row < rows) {
    remove += left[row] ?? "";
    row += 1;
  }
  while (column < cols) {
    insert += right[column] ?? "";
    column += 1;
  }
  flush();

  return liftSpaces(segments);
}

/** Tokens carry their trailing whitespace, so move it into the neighbouring equal run. */
function liftSpaces(segments: DiffSegment[]): DiffSegment[] {
  const result: DiffSegment[] = [];
  segments.forEach((segment, index) => {
    if (segment.type === "equal") {
      result.push({ ...segment });
      return;
    }
    const remove = segment.remove.replace(/\s+$/, "");
    const insert = segment.insert.replace(/\s+$/, "");
    const space = /\s+$/.exec(segment.remove)?.[0] ?? /\s+$/.exec(segment.insert)?.[0] ?? "";
    result.push({ type: "change", remove, insert });
    if (space.length > 0) {
      const following = segments[index + 1];
      if (following?.type === "equal") following.text = space + following.text.replace(/^\s+/, "");
      else result.push({ type: "equal", text: space });
    }
  });
  return result;
}

function pendingIndexes(changes: DiffSegment[], decisions: Record<number, DiffDecision>): number[] {
  const pending: number[] = [];
  changes.forEach((change, index) => {
    if (change.type === "change" && decisions[index] === undefined) pending.push(index);
  });
  return pending;
}

function labelOf(segment: { remove: string; insert: string }): string {
  const remove = segment.remove.trim();
  const insert = segment.insert.trim();
  if (remove.length > 0 && insert.length > 0) return `replace “${remove}” with “${insert}”`;
  if (remove.length > 0) return `remove “${remove}”`;
  return `add “${insert}”`;
}

const reducedMotion = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

interface InlineItem {
  key: string;
  index: number;
  kind: "equal" | "change";
  text?: string;
  remove?: string;
  insert?: string;
  ordinal: number;
}

interface Placement {
  left: number;
  top: number;
  below: boolean;
}

@Component({
  selector: "dz-inline-diff",
  exportAs: "dzInlineDiff",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div [attr.class]="rootClass()" [attr.data-done]="reviewed() ? 'true' : null">
      <div #card class="ui-dfc__card" (keydown)="onKeyDown($event)">
        <div class="ui-dfc__body">
          @if (label()) {
            <div class="ui-dfc__label">
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path
                  d="M8 1.75c.3 2.9 1.35 3.95 4.25 4.25-2.9.3-3.95 1.35-4.25 4.25C7.7 7.35 6.65 6.3 3.75 6 6.65 5.7 7.7 4.65 8 1.75Z"
                />
                <path
                  d="M12.5 10.25c.15 1.25.6 1.7 1.75 1.75-1.15.15-1.6.6-1.75 1.75-.15-1.15-.6-1.6-1.75-1.75 1.15-.05 1.6-.5 1.75-1.75Z"
                />
              </svg>
              <span dir="auto" [attr.title]="label()">{{ label() }}</span>
            </div>
          }
          <p class="ui-dfc__text" dir="auto">
            @for (item of items(); track item.key) {
              @if (item.kind === "equal") {
                <span>{{ item.text }}</span>
              } @else {
                <span
                  #chg
                  class="ui-dfc__chg"
                  [attr.data-state]="decisionOf(item.index) ?? 'pending'"
                  [attr.data-active]="highlighted() === item.index ? 'true' : null"
                  [attr.role]="decisionOf(item.index) === undefined ? 'button' : null"
                  [attr.tabindex]="decisionOf(item.index) === undefined ? 0 : -1"
                  [attr.aria-label]="decisionOf(item.index) === undefined ? ariaOf(item) : null"
                  (focus)="highlighted.set(item.index)"
                  (click)="highlighted.set(item.index)"
                  (keydown)="onChangeKey($event, item.index)"
                  ><del
                    class="ui-dfc__del"
                    [attr.aria-hidden]="decisionOf(item.index) === 'accepted' ? true : null"
                    >{{ item.remove }}</del
                  >
                  @if ((item.insert ?? "").length > 0) {
                    <ins
                      class="ui-dfc__ins"
                      [attr.aria-hidden]="decisionOf(item.index) === 'rejected' ? true : null"
                      >{{ item.insert }}</ins
                    >
                  }
                </span>
              }
            }
          </p>
        </div>
        <div class="ui-dfc__foot">
          <div class="ui-dfc__bar">
            <div
              class="ui-dfc__layer"
              [attr.data-show]="reviewed() ? null : 'true'"
              [attr.inert]="reviewed() ? '' : null"
              [attr.aria-hidden]="reviewed() ? 'true' : null"
            >
              <span class="ui-dfc__count"
                ><span class="ui-dfc__num">{{ pending().length }}</span
                ><span class="ui-dfc__word">{{
                  pending().length === 1 ? "suggestion" : "suggestions"
                }}</span></span
              >
              <span class="ui-dfc__actions">
                <span class="ui-dfc__nav">
                  <button
                    uiButton
                    type="button"
                    class="ui-dfc__icon"
                    aria-label="Previous suggestion"
                    [disabled]="pending().length === 0"
                    (click)="step(-1)"
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path d="M10 12.5 5.5 8 10 3.5" />
                    </svg>
                  </button>
                  <button
                    uiButton
                    type="button"
                    class="ui-dfc__icon"
                    aria-label="Next suggestion"
                    [disabled]="pending().length === 0"
                    (click)="step(1)"
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path d="M6 3.5 10.5 8 6 12.5" />
                    </svg>
                  </button>
                </span>
                <button
                  uiButton
                  type="button"
                  class="ui-dfc__btn"
                  [disabled]="pending().length === 0"
                  (click)="decideAll('rejected')"
                >
                  Reject all
                </button>
                <button
                  uiButton
                  type="button"
                  class="ui-dfc__btn ui-dfc__btn--primary"
                  [disabled]="pending().length === 0"
                  (click)="decideAll('accepted')"
                >
                  Accept all
                </button>
              </span>
            </div>
            <div
              class="ui-dfc__layer"
              [attr.data-show]="reviewed() ? 'true' : null"
              [attr.inert]="reviewed() ? null : ''"
              [attr.aria-hidden]="reviewed() ? null : 'true'"
            >
              <span class="ui-dfc__count ui-dfc__count--done"
                ><svg class="ui-dfc__ok" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M3.75 8.4 6.6 11.1 12.25 5" pathLength="1" /></svg
                >All changes reviewed</span
              >
              <button
                #undoBtn
                uiButton
                type="button"
                class="ui-dfc__btn"
                [disabled]="history().length === 0"
                (click)="undo()"
              >
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M5.5 4 2.75 6.75 5.5 9.5" />
                  <path d="M3 6.75h6.5a3.75 3.75 0 0 1 0 7.5H7.5" />
                </svg>
                Undo
              </button>
            </div>
          </div>
        </div>
        <div
          #drawer
          class="ui-dfc__pop"
          role="group"
          aria-label="Review suggestion"
          [attr.aria-hidden]="open() ? null : 'true'"
          [attr.data-open]="open() ? 'true' : null"
          [attr.data-below]="open() && placement()?.below ? 'true' : null"
          [attr.data-snap]="snap() && open() ? 'true' : null"
          [attr.style]="drawerStyle()"
        >
          <button
            uiButton
            type="button"
            tabindex="-1"
            class="ui-dfc__pbtn ui-dfc__pbtn--primary"
            aria-label="Accept suggestion"
            (mousedown)="$event.preventDefault()"
            (click)="highlighted() !== null && decide(highlighted()!, 'accepted')"
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M3.75 8.4 6.6 11.1 12.25 5" />
            </svg>
            Accept
            <kbd>Y</kbd>
          </button>
          <button
            uiButton
            type="button"
            tabindex="-1"
            class="ui-dfc__pbtn"
            aria-label="Reject suggestion"
            (mousedown)="$event.preventDefault()"
            (click)="highlighted() !== null && decide(highlighted()!, 'rejected')"
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />
            </svg>
            Reject
            <kbd>N</kbd>
          </button>
        </div>
      </div>
      <span class="ui-dfc__sr" role="status" aria-live="polite">{{ message() }}</span>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InlineDiff implements OnInit, InlineDiffHandle {
  readonly original = input("");
  readonly suggested = input("");
  readonly changes = input<DiffSegment[]>();
  readonly label = input<string>();
  readonly className = input("");
  readonly onChange = output<string>();
  readonly onDone = output<string>();

  readonly segments = signal<DiffSegment[]>([]);
  readonly decisions = signal<Record<number, DiffDecision>>({});
  readonly highlighted = signal<number | null>(null);
  readonly history = signal<number[][]>([]);
  readonly message = signal("");
  readonly placement = signal<Placement | null>(null);
  readonly snap = signal(true);
  readonly focusTick = signal(0);

  private readonly cardRef = viewChild<ElementRef<HTMLElement>>("card");
  private readonly drawerRef = viewChild<ElementRef<HTMLElement>>("drawer");
  private readonly undoRef = viewChild<ElementRef<HTMLButtonElement>>("undoBtn");
  private readonly changeRefs = viewChildren<ElementRef<HTMLSpanElement>>("chg");
  private wasOpen: number | null = null;
  private pendingFocus: "undo" | number | null = null;

  protected readonly rootClass = computed(() => cn("ui-dfc", this.className()));
  protected readonly total = computed(
    () => this.segments().filter((segment) => segment.type === "change").length,
  );
  protected readonly pending = computed(() => pendingIndexes(this.segments(), this.decisions()));
  protected readonly reviewed = computed(() => this.total() > 0 && this.pending().length === 0);
  protected readonly open = computed(() => this.highlighted() !== null);
  protected readonly changeIndexes = computed(() => {
    const list: number[] = [];
    this.segments().forEach((segment, index) => {
      if (segment.type === "change") list.push(index);
    });
    return list;
  });
  protected readonly items = computed<InlineItem[]>(() => {
    let count = 0;
    return this.segments().map((segment, index) => {
      if (segment.type === "equal") {
        return { key: `equal-${index}`, index, kind: "equal", text: segment.text, ordinal: count };
      }
      count += 1;
      return {
        key: `change-${index}`,
        index,
        kind: "change",
        remove: segment.remove,
        insert: segment.insert,
        ordinal: count,
      };
    });
  });
  protected readonly drawerStyle = computed(() => {
    const placement = this.placement();
    if (!this.open() || !placement) return "";
    return cssText({ left: placement.left, top: placement.top });
  });

  constructor() {
    // Move focus ourselves: to the next pending change after a decision, to Undo once nothing
    // is left, and back to the change an undo re-opened.
    afterRenderEffect(() => {
      if (this.focusTick() === 0) return;
      const target = this.pendingFocus;
      if (target === null) return;
      this.pendingFocus = null;
      if (target === "undo") this.undoRef()?.nativeElement.focus();
      else this.changeAt(target)?.focus();
    });

    // The popover is anchored to the highlighted change, measured against the card, flipped
    // below when there is no room above and kept inside the card horizontally.
    afterRenderEffect(() => {
      const highlight = this.highlighted();
      const card = this.cardRef()?.nativeElement;
      const drawer = this.drawerRef()?.nativeElement;
      const change = highlight === null ? null : this.changeAt(highlight);
      if (highlight === null || !card || !drawer || !change) {
        if (highlight === null) this.wasOpen = null;
        return;
      }
      // Re-measure whenever the highlighted change moves: the focus effect above re-highlights
      // the next suggestion inside the same after-render pass that clears the highlight, so a
      // `highlight === null` frame never reaches this effect and `wasOpen === null` alone would
      // leave the drawer pinned to the first suggestion it ever measured.
      if (this.wasOpen !== highlight) {
        const width = drawer.offsetWidth;
        const height = drawer.offsetHeight;
        const cardBox = card.getBoundingClientRect();
        const changeBox = change.getBoundingClientRect();
        let left = changeBox.left - cardBox.left + changeBox.width / 2 - width / 2;
        left = Math.max(4, Math.min(left, cardBox.width - width - 4));
        const above = changeBox.top - cardBox.top - height - 6;
        const below = above < 0;
        this.placement.set({
          left,
          top: below ? changeBox.bottom - cardBox.top + 6 : above,
          below,
        });
        this.snap.set(true);
      } else {
        this.snap.set(false);
      }
      this.wasOpen = highlight;
    });
  }

  ngOnInit(): void {
    this.segments.set(this.changes() ?? diffWords(this.original(), this.suggested()));
  }

  decisionOf(index: number): DiffDecision | undefined {
    return this.decisions()[index];
  }

  ariaOf(item: InlineItem): string {
    return `Suggestion ${item.ordinal} of ${this.total()}: ${labelOf({
      remove: item.remove ?? "",
      insert: item.insert ?? "",
    })}. Press Y to accept, N to reject`;
  }

  private changeAt(index: number): HTMLSpanElement | undefined {
    const position = this.changeIndexes().indexOf(index);
    if (position < 0) return undefined;
    return this.changeRefs()[position]?.nativeElement;
  }

  private textOf(next: Record<number, DiffDecision>): string {
    return this.segments()
      .map((segment, index) => {
        if (segment.type === "equal") return segment.text;
        return next[index] === "accepted" ? segment.insert : segment.remove;
      })
      .join("");
  }

  private emit(next: Record<number, DiffDecision>): void {
    const text = this.textOf(next);
    this.onChange.emit(text);
    if (pendingIndexes(this.segments(), next).length === 0) this.onDone.emit(text);
  }

  protected speak(text: string): void {
    this.message.set(text);
    announce(text);
  }

  protected decide(index: number, decision: DiffDecision): void {
    const segment = this.segments()[index];
    if (!segment || segment.type !== "change") return;
    const next = { ...this.decisions(), [index]: decision };
    this.decisions.set(next);
    this.history.update((previous) => [...previous, [index]]);
    this.highlighted.set(null);
    const left = pendingIndexes(this.segments(), next).length;
    this.speak(
      `${decision === "accepted" ? "Accepted" : "Rejected"} ${labelOf(segment)}. ${
        left === 0 ? "Nothing left." : `${left} left.`
      }`,
    );
    this.emit(next);
    if (left === 0) {
      this.pendingFocus = "undo";
      this.focusTick.update((tick) => tick + 1);
      return;
    }
    const after = pendingIndexes(this.segments(), next).find((candidate) => candidate > index);
    const target = after ?? pendingIndexes(this.segments(), next)[0];
    this.pendingFocus = target ?? "undo";
    this.focusTick.update((tick) => tick + 1);
  }

  undo(): void {
    const last = this.history().at(-1);
    if (!last || last.length === 0) return;
    const next = { ...this.decisions() };
    for (const index of last) delete next[index];
    this.decisions.set(next);
    this.history.update((previous) => previous.slice(0, -1));
    this.pendingFocus = Math.min(...last);
    this.focusTick.update((tick) => tick + 1);
    const left = pendingIndexes(this.segments(), next).length;
    this.speak(`Undone. ${left === 0 ? "Nothing left." : `${left} left.`}`);
    this.onChange.emit(this.textOf(next));
  }

  protected decideAll(decision: DiffDecision): void {
    const targets = pendingIndexes(this.segments(), this.decisions());
    if (targets.length === 0) return;
    const next = { ...this.decisions() };
    for (const index of targets) next[index] = decision;
    this.decisions.set(next);
    this.history.update((previous) => [...previous, targets]);
    this.highlighted.set(null);
    this.pendingFocus = "undo";
    this.focusTick.update((tick) => tick + 1);
    this.speak(`${decision === "accepted" ? "Accepted" : "Rejected"} all. Nothing left.`);
    this.emit(next);
  }

  highlight(index: number | null): void {
    this.highlighted.set(index === null ? null : (this.changeIndexes()[index] ?? null));
  }

  accept(index: number): void {
    const change = this.changeIndexes()[index];
    if (change !== undefined) this.decide(change, "accepted");
  }

  reject(index: number): void {
    const change = this.changeIndexes()[index];
    if (change !== undefined) this.decide(change, "rejected");
  }

  acceptAll(): void {
    this.decideAll("accepted");
  }

  rejectAll(): void {
    this.decideAll("rejected");
  }

  reset(): void {
    this.decisions.set({});
    this.history.set([]);
    this.highlighted.set(null);
    this.message.set("");
  }

  protected step(delta: number): void {
    const pending = this.pending();
    if (pending.length === 0) return;
    const current = this.highlighted() === null ? -1 : pending.indexOf(this.highlighted()!);
    const base = current === -1 ? (delta > 0 ? -1 : 0) : current;
    const index = pending[(base + delta + pending.length) % pending.length];
    if (index === undefined) return;
    const active = document.activeElement;
    const inChange = active instanceof HTMLElement && active.classList.contains("ui-dfc__chg");
    this.highlighted.set(index);
    if (inChange) this.changeAt(index)?.focus();
    const change = this.changeAt(index);
    if (change && typeof change.scrollIntoView === "function") {
      change.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
    }
  }

  protected onChangeKey(event: KeyboardEvent, index: number): void {
    if (event.key !== " " && event.key !== "Spacebar") return;
    event.preventDefault();
    this.highlighted.set(index);
  }

  protected onKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    const inChange = target instanceof HTMLElement && target.classList.contains("ui-dfc__chg");
    if (event.key === "Escape") {
      this.highlighted.set(null);
      if (inChange) (target as HTMLElement).blur();
      return;
    }
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      this.step(-1);
      return;
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      this.step(1);
      return;
    }
    const highlight = this.highlighted();
    if (highlight === null) return;
    if (event.key === "y" || event.key === "Y" || event.key === "Enter") {
      event.preventDefault();
      this.decide(highlight, "accepted");
      return;
    }
    if (event.key === "n" || event.key === "N" || event.key === "Backspace") {
      event.preventDefault();
      this.decide(highlight, "rejected");
    }
  }
}
