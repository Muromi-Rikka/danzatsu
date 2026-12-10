"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/away-summary/away-summary.css";
import { Button } from "@danzatsu/agent-ui/button";

export type AwayKind = "needs-you" | "failed" | "done";

export interface AwayItem {
  id: string;
  title: string;
  kind: AwayKind;
  detail?: string;
  action?: string | false;
}

export interface AwaySummaryLabels {
  title: string;
  since: (clock: string) => string;
  done: (count: number) => string;
  attention: (count: number) => string;
  failed: (count: number) => string;
  action: Record<AwayKind, string>;
  showMore: (count: number) => string;
  showLess: string;
  gotIt: string;
  collapsed: (head: string, count: number) => string;
  empty: string;
}

/** Overrides are shallow except `action`, which merges per kind. */
export type AwaySummaryLabelOverrides = Partial<Omit<AwaySummaryLabels, "action">> & {
  action?: Partial<Record<AwayKind, string>>;
};

export interface AwaySummaryProps {
  since?: Date | number | string;
  items?: AwayItem[];
  onAction?: (id: string, item: AwayItem) => void | Promise<void>;
  onDismiss?: () => void;
  collapsed?: boolean;
  defaultCollapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  limit?: number;
  timeStyle?: "duration" | "clock";
  now?: Date | number;
  locale?: string;
  labels?: AwaySummaryLabelOverrides;
  className?: string;
}

const LABELS: AwaySummaryLabels = {
  title: "While you were away",
  since: (clock) => `since ${clock}`,
  done: (count) => `${count} done`,
  attention: (count) => `${count} need${count === 1 ? "s" : ""} you`,
  failed: (count) => `${count} failed`,
  action: { "needs-you": "Decide", failed: "Retry", done: "Open" },
  showMore: (count) => `Show ${count} more`,
  showLess: "Show less",
  gotIt: "Got it",
  collapsed: (head, count) => `You were away ${head} · ${count} update${count === 1 ? "" : "s"}`,
  empty: "Nothing happened while you were away",
};

function timeOf(value: Date | number | string | undefined): number | undefined {
  if (value === undefined) return undefined;
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number") return value;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? undefined : parsed;
}

/** The header: a moment, 14m, 2h 14m, 3d 12h. */
function awayDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 60_000));
  if (total < 1) return "a moment";
  if (total < 60) return `${total}m`;
  const hours = Math.floor(total / 60);
  if (hours < 24) return total % 60 ? `${hours}h ${total % 60}m` : `${hours}h`;
  const days = Math.floor(hours / 24);
  return hours % 24 ? `${days}d ${hours % 24}h` : `${days}d`;
}

function motionAllowed(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  if (document.documentElement.dataset.motion === "off") return false;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const NO_ITEMS: AwayItem[] = [];
const ORDER: AwayKind[] = ["needs-you", "failed", "done"];

function ChevronIcon({ up = false }: { up?: boolean }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      style={up ? { transform: "rotate(180deg)" } : undefined}
    >
      <path
        d="M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 14L8.5 17.5L19 6.5"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
    </svg>
  );
}

function MarkIcon({ kind }: { kind: AwayKind }) {
  if (kind === "needs-you") {
    return (
      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
        <circle className="ui-awc__halo" cx="7" cy="7" r="5.25" fill="var(--ui-awc-needs)" />
        <circle cx="7" cy="7" r="5.25" fill="none" stroke="var(--ui-awc-needs)" strokeWidth="1.5" />
        <circle cx="7" cy="7" r="2.25" fill="var(--ui-awc-needs)" />
      </svg>
    );
  }
  if (kind === "failed") {
    return (
      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
        <circle cx="7" cy="7" r="6" fill="var(--ui-awc-failed)" />
        <path d="M7 4v3.4" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="7" cy="9.8" r="0.85" fill="#fff" />
      </svg>
    );
  }
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <circle cx="7" cy="7" r="6" fill="var(--ui-awc-done)" />
      <path
        className="ui-awc__tick"
        d="M4.3 7.2 6.1 9 9.7 5.2"
        fill="none"
        stroke="#fff"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength="1"
      />
    </svg>
  );
}

export function AwaySummary({
  since,
  items = NO_ITEMS,
  onAction,
  onDismiss,
  collapsed,
  defaultCollapsed = false,
  onCollapsedChange,
  limit = 5,
  timeStyle = "duration",
  now,
  locale,
  labels,
  className,
}: AwaySummaryProps) {
  const text: AwaySummaryLabels = {
    ...LABELS,
    ...labels,
    action: { ...LABELS.action, ...labels?.action },
  };
  const [folded, setFolded] = useChange<boolean>(collapsed, defaultCollapsed, onCollapsedChange);
  const [expanded, setExpanded] = useState(false);
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(() => new Set());
  const [settled, setSettled] = useState(!folded);
  const [motion] = useState(motionAllowed);
  const [announce, setAnnounce] = useState("");
  const tick = useNow(now === undefined, undefined, 30_000);
  const clock = now === undefined ? tick : typeof now === "number" ? now : now.getTime();
  // It falls back to the clock when `since` is missing or unparsable.
  const sinceMs = timeOf(since) ?? clock;
  const cardId = `${useId()}-card`;

  const folderRef = useRef<HTMLDivElement>(null);
  const dividerRef = useRef<HTMLButtonElement>(null);
  const actionRefs = useRef(new Map<string, HTMLButtonElement>());
  const lastAction = useRef<string | null>(null);
  const wanted = useRef<"divider" | "action" | null>(null);
  const revealing = useRef(false);
  const seenKinds = useRef<Map<string, string> | null>(null);

  const sorted = items.toSorted((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
  const counts = {
    "needs-you": items.filter((item) => item.kind === "needs-you").length,
    failed: items.filter((item) => item.kind === "failed").length,
    done: items.filter((item) => item.kind === "done").length,
  };
  const total = items.length;
  const shownKinds = ORDER.filter((kind) => counts[kind] > 0);
  const visible = sorted.slice(0, limit);
  const revealed = sorted.slice(limit);
  const hidden = revealed.length;
  const firstActionId = sorted[0]?.id;
  const firstRevealedId = revealed[0]?.id;

  const head =
    timeStyle === "clock"
      ? text.since(
          new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(sinceMs),
        )
      : awayDuration(clock - sinceMs);
  const dividerText = text.collapsed(head, total);
  const moreLabel = text.showMore(hidden);
  const countsLabel = shownKinds.map((kind) => countLabel(kind, counts[kind], text)).join(", ");
  const attentionLabel = text.attention;

  useEffect(() => {
    if (!folded) {
      if (wanted.current === "action") {
        const target =
          (lastAction.current ? actionRefs.current.get(lastAction.current) : undefined) ??
          (firstActionId ? actionRefs.current.get(firstActionId) : undefined);
        target?.focus();
      }
      wanted.current = null;
      return;
    }
    if (wanted.current === "divider") {
      dividerRef.current?.focus();
    } else {
      const active = document.activeElement;
      if (active && folderRef.current?.contains(active)) dividerRef.current?.focus();
    }
    wanted.current = null;
  }, [folded, firstActionId, actionRefs, dividerRef, folderRef, wanted, lastAction]);

  // It drops `data-settled` as soon as the fold changes so the card clips
  // while it animates, then restores it on the grid-rows transition end.
  const lastFolded = useRef(folded);
  useLayoutEffect(() => {
    if (lastFolded.current === folded) return;
    lastFolded.current = folded;
    // eslint-disable-next-line react/set-state-in-effect -- the fold changed outside the handlers, so clipping restarts here
    setSettled(false);
  }, [folded]);

  useEffect(() => {
    if (motion || folded) return;
    // eslint-disable-next-line react/set-state-in-effect -- reduced motion has no transition to restore settled from
    setSettled(true);
  }, [motion, folded]);

  useEffect(() => {
    if (!expanded || !revealing.current) return;
    revealing.current = false;
    if (firstRevealedId) actionRefs.current.get(firstRevealedId)?.focus();
  }, [expanded, firstRevealedId, revealing, actionRefs]);

  useEffect(() => {
    const next = new Map(items.map((item) => [item.id, item.kind]));
    const before = seenKinds.current;
    seenKinds.current = next;
    if (!before) return;
    const changed = items.filter(
      (item) => before.has(item.id) && before.get(item.id) !== item.kind,
    );
    const added = items.filter((item) => !before.has(item.id));
    if (changed.length === 0 && added.length === 0) return;
    const parts = [...changed, ...added]
      .map((item) => `${item.title}: ${kindState(item.kind)}`)
      .join(". ");
    const needs = items.filter((item) => item.kind === "needs-you").length;
    setAnnounce(`${parts}. ${needs > 0 ? attentionLabel(needs) : "Nothing needs you"}`);
    // eslint-disable-next-line react/exhaustive-effect-dependencies -- announcements fire on changed items only
  }, [items, attentionLabel]);

  const fold = (target: "divider" | "action") => {
    wanted.current = target;
    setSettled(false);
    if (target === "divider") onDismiss?.();
    setFolded(target === "divider");
  };

  const openFromDivider = () => {
    fold("action");
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Escape" || folded) return;
    event.preventDefault();
    fold("divider");
  };

  const row = (item: AwayItem): ReactNode => {
    const action = item.action === false ? null : (item.action ?? text.action[item.kind]);
    const working = busyIds.has(item.id);
    return (
      <li
        key={item.id}
        className="ui-awc__row"
        data-kind={item.kind}
        data-row={item.id}
        data-detail={item.detail ? "" : undefined}
      >
        <span className="ui-awc__mark" data-pop={motion ? "" : undefined}>
          <MarkIcon kind={item.kind} />
          <span className="ui-awc__sr">{`${kindState(item.kind)}:`}</span>
        </span>
        <span className="ui-awc__text">
          <span className="ui-awc__name" dir="auto" title={item.title}>
            {item.title}
          </span>
          {item.detail && (
            <span
              className="ui-awc__detail"
              dir="auto"
              title={item.detail}
              data-pop={motion ? "" : undefined}
            >
              {item.detail}
            </span>
          )}
        </span>
        {action !== null && (
          <Button
            unstyled
            type="button"
            className="ui-awc__act"
            data-kind={item.kind}
            aria-label={`${action}: ${item.title}`}
            title={typeof item.action === "string" ? action : undefined}
            aria-busy={working ? true : undefined}
            aria-disabled={working ? true : undefined}
            ref={(element) => {
              if (element) actionRefs.current.set(item.id, element);
              else actionRefs.current.delete(item.id);
            }}
            onFocus={() => {
              lastAction.current = item.id;
            }}
            onClick={() => {
              if (working) return;
              const result = onAction?.(item.id, item);
              if (!result || typeof result.then !== "function") return;
              const clear = () => {
                setBusyIds((current) => {
                  const next = new Set(current);
                  next.delete(item.id);
                  return next;
                });
              };
              setBusyIds((current) => new Set(current).add(item.id));
              result.then(clear, clear);
            }}
          >
            <span className="ui-awc__act-label">{action}</span>
            {working && <span className="ui-awc__spin" aria-hidden="true" />}
          </Button>
        )}
      </li>
    );
  };

  return (
    <section
      className={cn("ui-awc", className)}
      aria-label={text.title}
      data-collapsed={folded ? "" : undefined}
      onKeyDown={onKeyDown}
    >
      <span className="ui-awc__sr" role="status" aria-live="polite">
        {announce}
      </span>
      <div className="ui-awc__fold" data-open={folded ? "" : undefined}>
        <div className="ui-awc__fold-in" inert={!folded}>
          <div className="ui-awc__divider">
            <span className="ui-awc__rule" aria-hidden="true" />
            <Button
              unstyled
              ref={dividerRef}
              type="button"
              className="ui-awc__divider-btn"
              aria-expanded={false}
              aria-controls={cardId}
              onClick={openFromDivider}
            >
              {counts["needs-you"] > 0 && (
                <span className="ui-awc__dot" data-kind="needs-you" aria-hidden="true" />
              )}
              <span className="ui-awc__divider-text" title={dividerText}>
                {dividerText}
              </span>
              {counts["needs-you"] > 0 && (
                <span className="ui-awc__sr">, {text.attention(counts["needs-you"])}</span>
              )}
              <ChevronIcon />
            </Button>
            <span className="ui-awc__rule" aria-hidden="true" />
          </div>
        </div>
      </div>
      <div
        ref={folderRef}
        className="ui-awc__fold"
        data-open={folded ? undefined : ""}
        data-settled={settled && !folded ? "" : undefined}
        onTransitionEnd={(event) => {
          if (event.target !== folderRef.current || event.propertyName !== "grid-template-rows") {
            return;
          }
          setSettled(true);
        }}
      >
        <div className="ui-awc__fold-in" inert={folded}>
          <div id={cardId} className="ui-awc__card">
            <header className="ui-awc__head">
              <h3 className="ui-awc__title">
                {text.title}
                <span className="ui-awc__when">
                  <span aria-hidden="true"> · </span>
                  <span className="ui-awc__sr">, </span>
                  {head}
                </span>
              </h3>
              {shownKinds.length > 0 && (
                <p className="ui-awc__counts" aria-label={countsLabel}>
                  {shownKinds.map((kind, position) => (
                    <span key={kind} className="ui-awc__count" aria-hidden="true">
                      {position > 0 && <span className="ui-awc__sep">·</span>}
                      <span className="ui-awc__dot" data-kind={kind} />
                      <span className="ui-awc__n">{countLabel(kind, counts[kind], text)}</span>
                    </span>
                  ))}
                </p>
              )}
            </header>
            {items.length === 0 ? (
              <p className="ui-awc__empty">{text.empty}</p>
            ) : (
              <div className="ui-awc__rows">
                <ul className="ui-awc__list">{visible.map(row)}</ul>
                {revealed.length > 0 && (
                  <div className="ui-awc__extra" data-open={expanded ? "" : undefined}>
                    <div className="ui-awc__extra-in" inert={!expanded}>
                      <ul className="ui-awc__list">{revealed.map(row)}</ul>
                    </div>
                  </div>
                )}
              </div>
            )}
            <footer className="ui-awc__foot">
              {revealed.length > 0 && (
                <Button
                  unstyled
                  type="button"
                  className="ui-awc__more"
                  aria-expanded={expanded}
                  onClick={() => {
                    if (expanded) {
                      setExpanded(false);
                      return;
                    }
                    revealing.current = true;
                    setExpanded(true);
                  }}
                >
                  {expanded ? text.showLess : moreLabel}
                  <ChevronIcon up={expanded} />
                </Button>
              )}
              <Button
                unstyled
                type="button"
                className="ui-awc__done-btn"
                aria-expanded={true}
                aria-controls={cardId}
                onClick={() => fold("divider")}
              >
                <CheckIcon />
                {text.gotIt}
              </Button>
            </footer>
          </div>
        </div>
      </div>
    </section>
  );
}

function countLabel(kind: AwayKind, count: number, text: AwaySummaryLabels): string {
  if (kind === "needs-you") return text.attention(count);
  if (kind === "failed") return text.failed(count);
  return text.done(count);
}

function kindState(kind: AwayKind): string {
  if (kind === "needs-you") return "needs you";
  return kind;
}
