/* oxlint-disable typescript/no-unnecessary-type-assertion */

import { For, Show, createEffect, createMemo, createSignal, onSettled, untrack } from "solid-js";
import type { JSX } from "@solidjs/web";
import { announce } from "@ui-sdk/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/inline-diff/inline-diff.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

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
  ref?: { current: InlineDiffHandle | null } | ((handle: InlineDiffHandle | null) => void);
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

  const flushChanges = () => {
    if (remove.length > 0 || insert.length > 0) {
      segments.push({ type: "change", remove, insert });
      remove = "";
      insert = "";
    }
  };

  const equal = (text: string) => {
    flushChanges();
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
  flushChanges();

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

const SPARK = (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d="M8 1.75c.3 2.9 1.35 3.95 4.25 4.25-2.9.3-3.95 1.35-4.25 4.25C7.7 7.35 6.65 6.3 3.75 6 6.65 5.7 7.7 4.65 8 1.75Z" />
    <path d="M12.5 10.25c.15 1.25.6 1.7 1.75 1.75-1.15.15-1.6.6-1.75 1.75-.15-1.15-.6-1.6-1.75-1.75 1.15-.05 1.6-.5 1.75-1.75Z" />
  </svg>
);

export function InlineDiff(props: InlineDiffProps) {
  const segments = untrack<DiffSegment[]>(
    () => props.changes ?? diffWords(props.original ?? "", props.suggested ?? ""),
  );
  const [decisions, setDecisions] = createSignal<Record<number, DiffDecision>>({});
  const [highlight, setHighlight] = createSignal<number | null>(null);
  const [history, setHistory] = createSignal<number[][]>([]);
  const [message, setMessage] = createSignal("");
  const [placement, setPlacement] = createSignal<{
    left: number;
    top: number;
    below: boolean;
  } | null>(null);
  const [snap, setSnap] = createSignal(true);
  // Bumped by every handler that queues a focus move; the only thing the focus effect reads.
  const [focusTick, setFocusTick] = createSignal(0);
  let wasOpen: number | null = null;
  let pendingFocus: "undo" | number | null = null;
  const changeRefs: Array<HTMLSpanElement | undefined> = [];
  let cardRef: HTMLDivElement | undefined;
  let drawerRef: HTMLDivElement | undefined;
  let undoRef: HTMLButtonElement | undefined;

  const pending = createMemo(() => pendingIndexes(segments, decisions()));
  const total = segments.filter((segment) => segment.type === "change").length;
  // The imperative handle indexes changes by ordinal, not by segment position (as the chunk does).
  const changeIndexes: number[] = [];
  segments.forEach((segment, index) => {
    if (segment.type === "change") changeIndexes.push(index);
  });
  const ordinals: number[] = [];
  {
    let count = 0;
    for (const segment of segments) {
      ordinals.push(segment.type === "change" ? (count += 1) : count);
    }
  }
  const reviewed = () => total > 0 && pending().length === 0;

  const textOf = (next: Record<number, DiffDecision>): string =>
    segments
      .map((segment, index) => {
        if (segment.type === "equal") return segment.text;
        return next[index] === "accepted" ? segment.insert : segment.remove;
      })
      .join("");

  const emit = (next: Record<number, DiffDecision>): void => {
    props.onChange?.(textOf(next));
    if (pendingIndexes(segments, next).length === 0) props.onDone?.(textOf(next));
  };

  const speak = (text: string): void => {
    setMessage(() => text);
    announce(text);
  };

  const decide = (index: number, decision: DiffDecision): void => {
    const segment = segments[index];
    if (!segment || segment.type !== "change") return;
    const next: Record<number, DiffDecision> = { ...decisions(), [index]: decision };
    setDecisions(() => next);
    setHistory((previous) => [...previous, [index]]);
    setHighlight(null);
    const left = pendingIndexes(segments, next).length;
    speak(
      `${decision === "accepted" ? "Accepted" : "Rejected"} ${labelOf(segment)}. ${
        left === 0 ? "Nothing left." : `${left} left.`
      }`,
    );
    emit(next);
    if (left === 0) {
      pendingFocus = "undo";
      setFocusTick((tick) => tick + 1);
      return;
    }
    const after = pendingIndexes(segments, next).find((candidate) => candidate > index);
    const target = after ?? pendingIndexes(segments, next)[0];
    pendingFocus = target ?? "undo";
    setFocusTick((tick) => tick + 1);
  };

  const undo = (): void => {
    const last = history().at(-1);
    if (!last || last.length === 0) return;
    const next: Record<number, DiffDecision> = { ...decisions() };
    for (const index of last) delete next[index];
    setDecisions(() => next);
    setHistory((previous) => previous.slice(0, -1));
    pendingFocus = Math.min(...last);
    setFocusTick((tick) => tick + 1);
    const left = pendingIndexes(segments, next).length;
    speak(`Undone. ${left === 0 ? "Nothing left." : `${left} left.`}`);
    props.onChange?.(textOf(next));
  };

  const decideAll = (decision: DiffDecision): void => {
    const targets = pendingIndexes(segments, decisions());
    if (targets.length === 0) return;
    const next: Record<number, DiffDecision> = { ...decisions() };
    for (const index of targets) next[index] = decision;
    setDecisions(() => next);
    setHistory((previous) => [...previous, targets]);
    setHighlight(null);
    pendingFocus = "undo";
    setFocusTick((tick) => tick + 1);
    speak(`${decision === "accepted" ? "Accepted" : "Rejected"} all. Nothing left.`);
    emit(next);
  };

  onSettled(() => {
    const handle: InlineDiffHandle = {
      highlight: (index) => setHighlight(index === null ? null : (changeIndexes[index] ?? null)),
      accept: (index) => {
        const change = changeIndexes[index];
        if (change !== undefined) decide(change, "accepted");
      },
      reject: (index) => {
        const change = changeIndexes[index];
        if (change !== undefined) decide(change, "rejected");
      },
      acceptAll: () => decideAll("accepted"),
      rejectAll: () => decideAll("rejected"),
      undo,
      reset: () => {
        setDecisions(() => ({}) as Record<number, DiffDecision>);
        setHistory(() => [] as number[][]);
        setHighlight(() => null);
        setMessage(() => "");
      },
    };
    const target = props.ref;
    if (typeof target === "function") target(handle);
    else if (target) target.current = handle;
    return () => {
      if (typeof target === "function") target(null);
      else if (target) target.current = null;
    };
  });

  // Move focus ourselves: to the next pending change after a decision, to Undo once nothing
  // is left, and back to the change an undo re-opened.
  createEffect(
    () => focusTick(),
    (tick) => {
      if (tick === 0) return;
      const target = pendingFocus;
      if (target === null) return;
      pendingFocus = null;
      if (target === "undo") undoRef?.focus();
      else changeRefs[target]?.focus();
    },
  );

  // The popover is anchored to the highlighted change, measured against the card, flipped
  // below when there is no room above and kept inside the card horizontally.
  createEffect(
    () => highlight(),
    (at) => {
      const card = cardRef;
      const drawer = drawerRef;
      const change = at === null ? undefined : changeRefs[at];
      if (at === null || !card || !drawer || !change) {
        if (at === null) {
          wasOpen = null;
        }
        return;
      }
      if (wasOpen === null) {
        const width = drawer.offsetWidth;
        const height = drawer.offsetHeight;
        const cardBox = card.getBoundingClientRect();
        const changeBox = change.getBoundingClientRect();
        let left = changeBox.left - cardBox.left + changeBox.width / 2 - width / 2;
        left = Math.max(4, Math.min(left, cardBox.width - width - 4));
        const above = changeBox.top - cardBox.top - height - 6;
        const below = above < 0;
        setPlacement(() => ({
          left,
          top: below ? changeBox.bottom - cardBox.top + 6 : above,
          below,
        }));
        setSnap(() => true);
      } else {
        setSnap(() => false);
      }
      wasOpen = at;
    },
  );

  const step = (delta: number): void => {
    if (pending().length === 0) return;
    const at = highlight();
    const current = at === null ? -1 : pending().indexOf(at);
    const base = current === -1 ? (delta > 0 ? -1 : 0) : current;
    const index = pending()[(base + delta + pending().length) % pending().length];
    if (index === undefined) return;
    const active = document.activeElement;
    const inChange = active instanceof HTMLElement && active.classList.contains("ui-dfc__chg");
    setHighlight(() => index);
    if (inChange) changeRefs[index]?.focus();
    const change = changeRefs[index];
    if (change && typeof change.scrollIntoView === "function") {
      change.scrollIntoView({
        block: "nearest",
        behavior: reducedMotion() ? "auto" : "smooth",
      });
    }
  };

  const onKeyDown = (event: KeyboardEvent & { currentTarget: HTMLDivElement }): void => {
    const target = event.target;
    const inChange = target instanceof HTMLElement && target.classList.contains("ui-dfc__chg");
    if (event.key === "Escape") {
      setHighlight(() => null);
      if (inChange) target.blur();
      return;
    }
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      step(-1);
      return;
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      step(1);
      return;
    }
    const at = highlight();
    if (at === null) return;
    if (event.key === "y" || event.key === "Y" || event.key === "Enter") {
      event.preventDefault();
      decide(at, "accepted");
      return;
    }
    if (event.key === "n" || event.key === "N" || event.key === "Backspace") {
      event.preventDefault();
      decide(at, "rejected");
    }
  };

  const open = (): boolean => highlight() !== null;
  const drawerStyle = (): JSX.CSSProperties | undefined => {
    const box = placement();
    return box ? { left: `${box.left}px`, top: `${box.top}px` } : undefined;
  };

  // Segments are captured at mount, so a key built from the segment and its slot stays stable.
  const items = segments.map((segment, index) => ({
    segment,
    index,
    key: `${segment.type}-${index}`,
  }));

  return (
    <div class={cn("ui-dfc", props.className)} data-done={reviewed() ? "true" : undefined}>
      <div
        class="ui-dfc__card"
        ref={(element) => {
          cardRef = element;
        }}
        onKeyDown={onKeyDown}
      >
        <div class="ui-dfc__body">
          <Show when={props.label}>
            {(label) => (
              <div class="ui-dfc__label">
                {SPARK}
                <span dir="auto" title={label()}>
                  {label()}
                </span>
              </div>
            )}
          </Show>
          <p class="ui-dfc__text" dir="auto">
            <For each={items} keyed={(item) => item.key}>
              {(item) => {
                const segment = item().segment;
                const index = item().index;
                if (segment.type === "equal") {
                  return <span>{segment.text}</span>;
                }
                const decision = () => decisions()[index];
                return (
                  <span
                    class="ui-dfc__chg"
                    data-state={decision() ?? "pending"}
                    data-active={highlight() === index ? "true" : undefined}
                    role={decision() === undefined ? "button" : undefined}
                    tabindex={decision() === undefined ? 0 : -1}
                    aria-label={
                      decision() === undefined
                        ? `Suggestion ${ordinals[index]} of ${total}: ${labelOf(segment)}. Press Y to accept, N to reject`
                        : undefined
                    }
                    ref={(element) => {
                      changeRefs[index] = element;
                    }}
                    onFocusIn={() => setHighlight(() => index)}
                    onClick={() => setHighlight(() => index)}
                    onKeyDown={(event) => {
                      if (event.key !== " " && event.key !== "Spacebar") return;
                      event.preventDefault();
                      setHighlight(() => index);
                    }}
                  >
                    <del
                      class="ui-dfc__del"
                      aria-hidden={decision() === "accepted" ? "true" : undefined}
                    >
                      {segment.remove}
                    </del>
                    <Show when={segment.insert.length > 0}>
                      <ins
                        class="ui-dfc__ins"
                        aria-hidden={decision() === "rejected" ? "true" : undefined}
                      >
                        {segment.insert}
                      </ins>
                    </Show>
                  </span>
                );
              }}
            </For>
          </p>
        </div>
        <div class="ui-dfc__foot">
          <div class="ui-dfc__bar">
            <div
              class="ui-dfc__layer"
              data-show={reviewed() ? undefined : "true"}
              inert={reviewed() ? true : undefined}
              aria-hidden={reviewed() ? "true" : undefined}
            >
              <span class="ui-dfc__count">
                <span class="ui-dfc__num">{pending().length}</span>
                <span class="ui-dfc__word">
                  {pending().length === 1 ? "suggestion" : "suggestions"}
                </span>
              </span>
              <span class="ui-dfc__actions">
                <span class="ui-dfc__nav">
                  <Button
                    unstyled
                    type="button"
                    class="ui-dfc__icon"
                    aria-label="Previous suggestion"
                    onClick={() => step(-1)}
                    disabled={pending().length === 0}
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path d="M10 12.5 5.5 8 10 3.5" />
                    </svg>
                  </Button>
                  <Button
                    unstyled
                    type="button"
                    class="ui-dfc__icon"
                    aria-label="Next suggestion"
                    onClick={() => step(1)}
                    disabled={pending().length === 0}
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path d="M6 3.5 10.5 8 6 12.5" />
                    </svg>
                  </Button>
                </span>
                <Button
                  unstyled
                  type="button"
                  class="ui-dfc__btn"
                  onClick={() => decideAll("rejected")}
                  disabled={pending().length === 0}
                >
                  Reject all
                </Button>
                <Button
                  unstyled
                  type="button"
                  class="ui-dfc__btn ui-dfc__btn--primary"
                  onClick={() => decideAll("accepted")}
                  disabled={pending().length === 0}
                >
                  Accept all
                </Button>
              </span>
            </div>
            <div
              class="ui-dfc__layer"
              data-show={reviewed() ? "true" : undefined}
              inert={reviewed() ? undefined : true}
              aria-hidden={reviewed() ? undefined : "true"}
            >
              <span class="ui-dfc__count ui-dfc__count--done">
                <svg class="ui-dfc__ok" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M3.75 8.4 6.6 11.1 12.25 5" pathLength="1" />
                </svg>
                All changes reviewed
              </span>
              <Button
                unstyled
                type="button"
                class="ui-dfc__btn"
                ref={(element) => {
                  undoRef = element;
                }}
                disabled={history().length === 0}
                onClick={undo}
              >
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M5.5 4 2.75 6.75 5.5 9.5" />
                  <path d="M3 6.75h6.5a3.75 3.75 0 0 1 0 7.5H7.5" />
                </svg>
                Undo
              </Button>
            </div>
          </div>
        </div>
        <div
          class="ui-dfc__pop"
          role="group"
          aria-label="Review suggestion"
          aria-hidden={open() ? undefined : "true"}
          data-open={open() ? "true" : undefined}
          data-below={open() && placement()?.below ? "true" : undefined}
          data-snap={snap() && open() ? "true" : undefined}
          ref={(element) => {
            drawerRef = element;
          }}
          style={open() ? drawerStyle() : undefined}
        >
          <Button
            unstyled
            type="button"
            tabindex={-1}
            class="ui-dfc__pbtn ui-dfc__pbtn--primary"
            aria-label="Accept suggestion"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              const at = highlight();
              if (at !== null) decide(at, "accepted");
            }}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M3.75 8.4 6.6 11.1 12.25 5" />
            </svg>
            Accept
            <kbd>Y</kbd>
          </Button>
          <Button
            unstyled
            type="button"
            tabindex={-1}
            class="ui-dfc__pbtn"
            aria-label="Reject suggestion"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              const at = highlight();
              if (at !== null) decide(at, "rejected");
            }}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />
            </svg>
            Reject
            <kbd>N</kbd>
          </Button>
        </div>
      </div>
      <span class="ui-dfc__sr" role="status" aria-live="polite">
        {message()}
      </span>
    </div>
  );
}
