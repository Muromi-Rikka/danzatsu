"use client";

import {
  useCallback,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type Ref,
} from "react";
import { announce } from "@ui-sdk/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/inline-diff/inline-diff.css";
import { Button } from "@danzatsu/agent-ui/button";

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
  ref?: Ref<InlineDiffHandle>;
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

const SPARK = (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d="M8 1.75c.3 2.9 1.35 3.95 4.25 4.25-2.9.3-3.95 1.35-4.25 4.25C7.7 7.35 6.65 6.3 3.75 6 6.65 5.7 7.7 4.65 8 1.75Z" />
    <path d="M12.5 10.25c.15 1.25.6 1.7 1.75 1.75-1.15.15-1.6.6-1.75 1.75-.15-1.15-.6-1.6-1.75-1.75 1.15-.05 1.6-.5 1.75-1.75Z" />
  </svg>
);

export function InlineDiff({
  original = "",
  suggested = "",
  changes,
  onChange,
  onDone,
  label,
  ref,
  className,
}: InlineDiffProps) {
  const [segments] = useState<DiffSegment[]>(() => changes ?? diffWords(original, suggested));
  const [decisions, setDecisions] = useState<Record<number, DiffDecision>>({});
  const [highlight, setHighlight] = useState<number | null>(null);
  const [history, setHistory] = useState<number[][]>([]);
  const [message, setMessage] = useState("");
  const [placement, setPlacement] = useState<{ left: number; top: number; below: boolean } | null>(
    null,
  );
  const [snap, setSnap] = useState(true);
  // Bumped by every handler that queues a focus move; the only thing the focus effect reads.
  const [focusTick, setFocusTick] = useState(0);
  const wasOpen = useRef<number | null>(null);
  const pendingFocus = useRef<"undo" | number | null>(null);
  const changeRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const cardRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const undoRef = useRef<HTMLButtonElement>(null);

  const pending = useMemo(() => pendingIndexes(segments, decisions), [segments, decisions]);
  const total = useMemo(
    () => segments.filter((segment) => segment.type === "change").length,
    [segments],
  );
  // The imperative handle indexes changes by ordinal, not by segment position (as the chunk does).
  const changeIndexes = useMemo(() => {
    const list: number[] = [];
    segments.forEach((segment, index) => {
      if (segment.type === "change") list.push(index);
    });
    return list;
  }, [segments]);
  const ordinals = useMemo(() => {
    const result = [];
    let count = 0;
    for (const segment of segments) {
      result.push(segment.type === "change" ? (count += 1) : count);
    }
    return result;
  }, [segments]);
  const reviewed = total > 0 && pending.length === 0;

  const textOf = useCallback(
    (next: Record<number, DiffDecision>) =>
      segments
        .map((segment, index) => {
          if (segment.type === "equal") return segment.text;
          return next[index] === "accepted" ? segment.insert : segment.remove;
        })
        .join(""),
    [segments],
  );

  const emit = useCallback(
    (next: Record<number, DiffDecision>) => {
      onChange?.(textOf(next));
      if (pendingIndexes(segments, next).length === 0) onDone?.(textOf(next));
    },
    [onChange, onDone, segments, textOf],
  );

  const speak = useCallback((text: string) => {
    setMessage(text);
    announce(text);
  }, []);

  const decide = useCallback(
    (index: number, decision: DiffDecision) => {
      const segment = segments[index];
      if (!segment || segment.type !== "change") return;
      const next = { ...decisions, [index]: decision };
      setDecisions(next);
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
        pendingFocus.current = "undo";
        setFocusTick((tick) => tick + 1);
        return;
      }
      const after = pendingIndexes(segments, next).find((candidate) => candidate > index);
      const target = after ?? pendingIndexes(segments, next)[0];
      pendingFocus.current = target ?? "undo";
      setFocusTick((tick) => tick + 1);
    },
    [decisions, emit, segments, speak],
  );

  const undo = useCallback(() => {
    const last = history.at(-1);
    if (!last || last.length === 0) return;
    const next = { ...decisions };
    for (const index of last) delete next[index];
    setDecisions(next);
    setHistory((previous) => previous.slice(0, -1));
    pendingFocus.current = Math.min(...last);
    setFocusTick((tick) => tick + 1);
    const left = pendingIndexes(segments, next).length;
    speak(`Undone. ${left === 0 ? "Nothing left." : `${left} left.`}`);
    onChange?.(textOf(next));
  }, [decisions, history, onChange, segments, speak, textOf]);

  const decideAll = useCallback(
    (decision: DiffDecision) => {
      const targets = pendingIndexes(segments, decisions);
      if (targets.length === 0) return;
      const next = { ...decisions };
      for (const index of targets) next[index] = decision;
      setDecisions(next);
      setHistory((previous) => [...previous, targets]);
      setHighlight(null);
      pendingFocus.current = "undo";
      setFocusTick((tick) => tick + 1);
      speak(`${decision === "accepted" ? "Accepted" : "Rejected"} all. Nothing left.`);
      emit(next);
    },
    [decisions, emit, segments, speak],
  );

  useImperativeHandle(ref, () => ({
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
      setDecisions({});
      setHistory([]);
      setHighlight(null);
      setMessage("");
    },
  }));

  // Move focus ourselves: to the next pending change after a decision, to Undo once nothing
  // is left, and back to the change an undo re-opened.
  useLayoutEffect(() => {
    if (focusTick === 0) return;
    const target = pendingFocus.current;
    if (target === null) return;
    pendingFocus.current = null;
    if (target === "undo") undoRef.current?.focus();
    else changeRefs.current[target]?.focus();
  }, [focusTick]);

  // The popover is anchored to the highlighted change, measured against the card, flipped
  // below when there is no room above and kept inside the card horizontally.
  useLayoutEffect(() => {
    const card = cardRef.current;
    const drawer = drawerRef.current;
    const change = highlight === null ? null : changeRefs.current[highlight];
    if (highlight === null || !card || !drawer || !change) {
      if (highlight === null) {
        wasOpen.current = null;
      }
      return;
    }
    if (wasOpen.current === null) {
      const width = drawer.offsetWidth;
      const height = drawer.offsetHeight;
      const cardBox = card.getBoundingClientRect();
      const changeBox = change.getBoundingClientRect();
      let left = changeBox.left - cardBox.left + changeBox.width / 2 - width / 2;
      left = Math.max(4, Math.min(left, cardBox.width - width - 4));
      const above = changeBox.top - cardBox.top - height - 6;
      const below = above < 0;
      setPlacement({ left, top: below ? changeBox.bottom - cardBox.top + 6 : above, below });
      setSnap(true);
    } else {
      setSnap(false);
    }
    wasOpen.current = highlight;
  }, [highlight]);

  const step = useCallback(
    (delta: number) => {
      if (pending.length === 0) return;
      const current = highlight === null ? -1 : pending.indexOf(highlight);
      const base = current === -1 ? (delta > 0 ? -1 : 0) : current;
      const index = pending[(base + delta + pending.length) % pending.length];
      if (index === undefined) return;
      const active = document.activeElement;
      const inChange = active instanceof HTMLElement && active.classList.contains("ui-dfc__chg");
      setHighlight(index);
      if (inChange) changeRefs.current[index]?.focus();
      const change = changeRefs.current[index];
      if (change && typeof change.scrollIntoView === "function") {
        change.scrollIntoView({
          block: "nearest",
          behavior: reducedMotion() ? "auto" : "smooth",
        });
      }
    },
    [highlight, pending],
  );

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target;
    const inChange = target instanceof HTMLElement && target.classList.contains("ui-dfc__chg");
    if (event.key === "Escape") {
      setHighlight(null);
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
    if (highlight === null) return;
    if (event.key === "y" || event.key === "Y" || event.key === "Enter") {
      event.preventDefault();
      decide(highlight, "accepted");
      return;
    }
    if (event.key === "n" || event.key === "N" || event.key === "Backspace") {
      event.preventDefault();
      decide(highlight, "rejected");
    }
  };

  const open = highlight !== null;
  const drawerStyle: CSSProperties | undefined = placement
    ? { left: placement.left, top: placement.top }
    : undefined;

  // Segments are captured at mount, so a key built from the segment and its slot stays stable.
  const items = segments.map((segment, index) => ({
    segment,
    index,
    key: `${segment.type}-${index}`,
  }));

  return (
    <div className={cn("ui-dfc", className)} data-done={reviewed ? "true" : undefined}>
      <div className="ui-dfc__card" ref={cardRef} onKeyDown={onKeyDown}>
        <div className="ui-dfc__body">
          {label ? (
            <div className="ui-dfc__label">
              {SPARK}
              <span dir="auto" title={label}>
                {label}
              </span>
            </div>
          ) : null}
          <p className="ui-dfc__text" dir="auto">
            {items.map(({ segment, index, key }) => {
              if (segment.type === "equal") {
                return <span key={key}>{segment.text}</span>;
              }
              const decision = decisions[index];
              return (
                <span
                  key={key}
                  className="ui-dfc__chg"
                  data-state={decision ?? "pending"}
                  data-active={highlight === index ? "true" : undefined}
                  role={decision === undefined ? "button" : undefined}
                  tabIndex={decision === undefined ? 0 : -1}
                  aria-label={
                    decision === undefined
                      ? `Suggestion ${ordinals[index]} of ${total}: ${labelOf(segment)}. Press Y to accept, N to reject`
                      : undefined
                  }
                  ref={(element) => {
                    changeRefs.current[index] = element;
                  }}
                  onFocus={() => setHighlight(index)}
                  onClick={() => setHighlight(index)}
                  onKeyDown={(event) => {
                    if (event.key !== " " && event.key !== "Spacebar") return;
                    event.preventDefault();
                    setHighlight(index);
                  }}
                >
                  <del
                    className="ui-dfc__del"
                    aria-hidden={decision === "accepted" ? true : undefined}
                  >
                    {segment.remove}
                  </del>
                  {segment.insert.length > 0 ? (
                    <ins
                      className="ui-dfc__ins"
                      aria-hidden={decision === "rejected" ? true : undefined}
                    >
                      {segment.insert}
                    </ins>
                  ) : null}
                </span>
              );
            })}
          </p>
        </div>
        <div className="ui-dfc__foot">
          <div className="ui-dfc__bar">
            <div
              className="ui-dfc__layer"
              data-show={reviewed ? undefined : "true"}
              inert={reviewed ? true : undefined}
              aria-hidden={reviewed ? "true" : undefined}
            >
              <span className="ui-dfc__count">
                <span className="ui-dfc__num">{pending.length}</span>
                <span className="ui-dfc__word">
                  {pending.length === 1 ? "suggestion" : "suggestions"}
                </span>
              </span>
              <span className="ui-dfc__actions">
                <span className="ui-dfc__nav">
                  <Button
                    unstyled
                    type="button"
                    className="ui-dfc__icon"
                    aria-label="Previous suggestion"
                    onClick={() => step(-1)}
                    disabled={pending.length === 0}
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path d="M10 12.5 5.5 8 10 3.5" />
                    </svg>
                  </Button>
                  <Button
                    unstyled
                    type="button"
                    className="ui-dfc__icon"
                    aria-label="Next suggestion"
                    onClick={() => step(1)}
                    disabled={pending.length === 0}
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path d="M6 3.5 10.5 8 6 12.5" />
                    </svg>
                  </Button>
                </span>
                <Button
                  unstyled
                  type="button"
                  className="ui-dfc__btn"
                  onClick={() => decideAll("rejected")}
                  disabled={pending.length === 0}
                >
                  Reject all
                </Button>
                <Button
                  unstyled
                  type="button"
                  className="ui-dfc__btn ui-dfc__btn--primary"
                  onClick={() => decideAll("accepted")}
                  disabled={pending.length === 0}
                >
                  Accept all
                </Button>
              </span>
            </div>
            <div
              className="ui-dfc__layer"
              data-show={reviewed ? "true" : undefined}
              inert={reviewed ? undefined : true}
              aria-hidden={reviewed ? undefined : "true"}
            >
              <span className="ui-dfc__count ui-dfc__count--done">
                <svg className="ui-dfc__ok" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M3.75 8.4 6.6 11.1 12.25 5" pathLength="1" />
                </svg>
                All changes reviewed
              </span>
              <Button
                unstyled
                type="button"
                className="ui-dfc__btn"
                ref={undoRef}
                disabled={history.length === 0}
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
          className="ui-dfc__pop"
          role="group"
          aria-label="Review suggestion"
          aria-hidden={open ? undefined : "true"}
          data-open={open ? "true" : undefined}
          data-below={open && placement?.below ? "true" : undefined}
          data-snap={snap && open ? "true" : undefined}
          ref={drawerRef}
          style={open ? drawerStyle : undefined}
        >
          <Button
            unstyled
            type="button"
            tabIndex={-1}
            className="ui-dfc__pbtn ui-dfc__pbtn--primary"
            aria-label="Accept suggestion"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              if (highlight !== null) decide(highlight, "accepted");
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
            tabIndex={-1}
            className="ui-dfc__pbtn"
            aria-label="Reject suggestion"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              if (highlight !== null) decide(highlight, "rejected");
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
      <span className="ui-dfc__sr" role="status" aria-live="polite">
        {message}
      </span>
    </div>
  );
}
