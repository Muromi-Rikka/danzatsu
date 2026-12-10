import {
  For,
  Match,
  Switch,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onSettled,
  untrack,
  type Accessor,
} from "solid-js";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/away-summary/away-summary.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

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

function ChevronIcon(props: { up?: boolean }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      style={props.up ? { transform: "rotate(180deg)" } : undefined}
    >
      <path
        d="M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="1.8"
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
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="1.8"
      />
    </svg>
  );
}

/** Swaps on kind changes like React's re-render: the done tick must mount to draw. */
function MarkIcon(props: { kind: AwayKind }) {
  return (
    <Switch>
      <Match when={props.kind === "needs-you"}>
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
          <circle class="ui-awc__halo" cx="7" cy="7" r="5.25" fill="var(--ui-awc-needs)" />
          <circle
            cx="7"
            cy="7"
            r="5.25"
            fill="none"
            stroke="var(--ui-awc-needs)"
            stroke-width="1.5"
          />
          <circle cx="7" cy="7" r="2.25" fill="var(--ui-awc-needs)" />
        </svg>
      </Match>
      <Match when={props.kind === "failed"}>
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
          <circle cx="7" cy="7" r="6" fill="var(--ui-awc-failed)" />
          <path d="M7 4v3.4" stroke="#fff" stroke-width="1.5" stroke-linecap="round" />
          <circle cx="7" cy="9.8" r="0.85" fill="#fff" />
        </svg>
      </Match>
      <Match when={props.kind === "done"}>
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
          <circle cx="7" cy="7" r="6" fill="var(--ui-awc-done)" />
          <path
            class="ui-awc__tick"
            d="M4.3 7.2 6.1 9 9.7 5.2"
            fill="none"
            stroke="#fff"
            stroke-width="1.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            pathLength="1"
          />
        </svg>
      </Match>
    </Switch>
  );
}

export function AwaySummary(props: AwaySummaryProps) {
  const text = createMemo<AwaySummaryLabels>(() => ({
    ...LABELS,
    ...props.labels,
    action: { ...LABELS.action, ...props.labels?.action },
  }));
  const items = (): AwayItem[] => (props.items === undefined ? NO_ITEMS : props.items);
  const limit = (): number => (props.limit === undefined ? 5 : props.limit);
  const [folded, setFolded] = useChange<boolean>(
    () => props.collapsed,
    untrack(() => (props.defaultCollapsed === undefined ? false : props.defaultCollapsed)),
    props.onCollapsedChange,
  );
  const [expanded, setExpanded] = createSignal(false);
  const [busyIds, setBusyIds] = createSignal<ReadonlySet<string>>(new Set());
  const [settled, setSettled] = createSignal(!untrack(() => folded()));
  const motion = motionAllowed();
  const [announce, setAnnounce] = createSignal("");
  const tick = useNow(
    () => props.now === undefined,
    () => undefined,
    30_000,
  );
  const clock = (): number => {
    const fixed = props.now;
    if (fixed === undefined) return tick();
    return typeof fixed === "number" ? fixed : fixed.getTime();
  };
  // It falls back to the clock when `since` is missing or unparsable.
  const sinceMs = (): number => timeOf(props.since) ?? clock();
  const cardId = `${createUniqueId()}-card`;

  let folderEl: HTMLDivElement | undefined;
  let dividerEl: HTMLButtonElement | undefined;
  const actionRefs = new Map<string, HTMLButtonElement>();
  let lastAction: string | null = null;
  let wanted: "divider" | "action" | null = null;
  let revealing = false;
  let seenKinds: Map<string, AwayKind> | null = null;

  const sorted = createMemo(() =>
    items().toSorted((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind)),
  );
  const counts = createMemo(() => {
    const source = items();
    return {
      "needs-you": source.filter((item) => item.kind === "needs-you").length,
      failed: source.filter((item) => item.kind === "failed").length,
      done: source.filter((item) => item.kind === "done").length,
    };
  });
  const total = (): number => items().length;
  const shownKinds = createMemo(() => ORDER.filter((kind) => counts()[kind] > 0));
  const visible = (): AwayItem[] => sorted().slice(0, limit());
  const revealed = (): AwayItem[] => sorted().slice(limit());
  const hidden = (): number => revealed().length;
  const firstActionId = (): string | undefined => sorted()[0]?.id;
  const firstRevealedId = (): string | undefined => revealed()[0]?.id;

  const head = (): string => {
    if (props.timeStyle === "clock") {
      return text().since(
        new Intl.DateTimeFormat(props.locale, { hour: "numeric", minute: "2-digit" }).format(
          sinceMs(),
        ),
      );
    }
    return awayDuration(clock() - sinceMs());
  };
  const dividerText = (): string => text().collapsed(head(), total());
  const moreLabel = (): string => text().showMore(hidden());
  const countsLabel = (): string =>
    shownKinds()
      .map((kind) => countLabel(kind, counts()[kind], text()))
      .join(", ");

  createEffect(
    () => [folded(), firstActionId()] as const,
    ([isFolded, firstId]) => {
      if (!isFolded) {
        if (wanted === "action") {
          const target =
            (lastAction !== null ? actionRefs.get(lastAction) : undefined) ??
            (firstId ? actionRefs.get(firstId) : undefined);
          target?.focus();
        }
        wanted = null;
        return;
      }
      if (wanted === "divider") {
        dividerEl?.focus();
      } else {
        const active = document.activeElement;
        if (active && folderEl?.contains(active)) dividerEl?.focus();
      }
      wanted = null;
    },
  );

  // It drops `data-settled` as soon as the fold changes so the card clips
  // while it animates, then restores it on the grid-rows transition end.
  let lastFolded = untrack(() => folded());
  createEffect(
    () => folded(),
    (isFolded) => {
      if (lastFolded === isFolded) return;
      lastFolded = isFolded;
      setSettled(false);
    },
  );

  createEffect(
    () => folded(),
    (isFolded) => {
      if (motion || isFolded) return;
      setSettled(true);
    },
  );

  createEffect(
    () => [expanded(), firstRevealedId()] as const,
    ([isExpanded, firstId]) => {
      if (!isExpanded || !revealing) return;
      revealing = false;
      if (firstId) actionRefs.get(firstId)?.focus();
    },
  );

  createEffect(
    () => [items(), text()] as const,
    ([currentItems, labels]) => {
      const next = new Map<string, AwayKind>(
        currentItems.map((item) => [item.id, item.kind] as const),
      );
      const before = seenKinds;
      seenKinds = next;
      if (!before) return;
      const changed = currentItems.filter(
        (item) => before.has(item.id) && before.get(item.id) !== item.kind,
      );
      const added = currentItems.filter((item) => !before.has(item.id));
      if (changed.length === 0 && added.length === 0) return;
      const parts = [...changed, ...added]
        .map((item) => `${item.title}: ${kindState(item.kind)}`)
        .join(". ");
      const needs = currentItems.filter((item) => item.kind === "needs-you").length;
      setAnnounce(`${parts}. ${needs > 0 ? labels.attention(needs) : "Nothing needs you"}`);
    },
  );

  const fold = (target: "divider" | "action"): void => {
    wanted = target;
    setSettled(false);
    if (target === "divider") props.onDismiss?.();
    setFolded(target === "divider");
  };

  const openFromDivider = (): void => {
    fold("action");
  };

  const onKeyDown = (event: KeyboardEvent & { currentTarget: HTMLElement }): void => {
    if (event.key !== "Escape" || folded()) return;
    event.preventDefault();
    fold("divider");
  };

  // Keyed rows: `items` from a storyboard is a fresh object per tick, so the
  // key must be the id or every update remounts the row and replays its motion.
  const row = (item: Accessor<AwayItem>) => {
    const id = item().id;
    let node: HTMLButtonElement | undefined;
    onSettled(() => () => {
      if (node && actionRefs.get(id) === node) actionRefs.delete(id);
    });
    const action = (): string | null => {
      const own = item().action;
      return own === false ? null : (own ?? text().action[item().kind]);
    };
    const working = (): boolean => busyIds().has(id);
    return (
      <li
        class="ui-awc__row"
        data-kind={item().kind}
        data-row={id}
        data-detail={item().detail ? "" : undefined}
      >
        <span class="ui-awc__mark" data-pop={motion ? "" : undefined}>
          <MarkIcon kind={item().kind} />
          <span class="ui-awc__sr">{`${kindState(item().kind)}:`}</span>
        </span>
        <span class="ui-awc__text">
          <span class="ui-awc__name" dir="auto" title={item().title}>
            {item().title}
          </span>
          {item().detail ? (
            <span
              class="ui-awc__detail"
              dir="auto"
              title={item().detail}
              data-pop={motion ? "" : undefined}
            >
              {item().detail}
            </span>
          ) : null}
        </span>
        {action() !== null ? (
          <Button
            unstyled
            type="button"
            class="ui-awc__act"
            data-kind={item().kind}
            aria-label={`${action()}: ${item().title}`}
            title={typeof item().action === "string" ? (action() ?? undefined) : undefined}
            aria-busy={working() ? "true" : undefined}
            aria-disabled={working() ? "true" : undefined}
            ref={(element) => {
              node = element;
              actionRefs.set(id, element);
            }}
            onFocusIn={() => {
              lastAction = id;
            }}
            onClick={() => {
              if (working()) return;
              const result = props.onAction?.(id, item());
              if (!result || typeof result.then !== "function") return;
              const clear = () => {
                setBusyIds((current) => {
                  const next = new Set(current);
                  next.delete(id);
                  return next;
                });
              };
              setBusyIds((current) => new Set(current).add(id));
              result.then(clear, clear);
            }}
          >
            <span class="ui-awc__act-label">{action()}</span>
            {working() ? <span class="ui-awc__spin" aria-hidden="true" /> : null}
          </Button>
        ) : null}
      </li>
    );
  };

  return (
    <section
      class={cn("ui-awc", props.className)}
      aria-label={text().title}
      data-collapsed={folded() ? "" : undefined}
      onKeyDown={onKeyDown}
    >
      <span class="ui-awc__sr" role="status" aria-live="polite">
        {announce()}
      </span>
      <div class="ui-awc__fold" data-open={folded() ? "" : undefined}>
        <div class="ui-awc__fold-in" inert={!folded()}>
          <div class="ui-awc__divider">
            <span class="ui-awc__rule" aria-hidden="true" />
            <Button
              unstyled
              ref={(element) => {
                dividerEl = element;
              }}
              type="button"
              class="ui-awc__divider-btn"
              aria-expanded="false"
              aria-controls={cardId}
              onClick={openFromDivider}
            >
              {counts()["needs-you"] > 0 ? (
                <span class="ui-awc__dot" data-kind="needs-you" aria-hidden="true" />
              ) : null}
              <span class="ui-awc__divider-text" title={dividerText()}>
                {dividerText()}
              </span>
              {counts()["needs-you"] > 0 ? (
                <span class="ui-awc__sr">, {text().attention(counts()["needs-you"])}</span>
              ) : null}
              <ChevronIcon />
            </Button>
            <span class="ui-awc__rule" aria-hidden="true" />
          </div>
        </div>
      </div>
      <div
        ref={(element) => {
          folderEl = element;
        }}
        class="ui-awc__fold"
        data-open={folded() ? undefined : ""}
        data-settled={settled() && !folded() ? "" : undefined}
        onTransitionEnd={(event) => {
          if (event.target !== folderEl || event.propertyName !== "grid-template-rows") {
            return;
          }
          setSettled(true);
        }}
      >
        <div class="ui-awc__fold-in" inert={folded()}>
          <div id={cardId} class="ui-awc__card">
            <header class="ui-awc__head">
              <h3 class="ui-awc__title">
                {text().title}
                <span class="ui-awc__when">
                  <span aria-hidden="true"> · </span>
                  <span class="ui-awc__sr">, </span>
                  {head()}
                </span>
              </h3>
              {shownKinds().length > 0 ? (
                <p class="ui-awc__counts" aria-label={countsLabel()}>
                  <For each={shownKinds()}>
                    {(kind, position) => (
                      <span class="ui-awc__count" aria-hidden="true">
                        {position() > 0 ? <span class="ui-awc__sep">·</span> : null}
                        <span class="ui-awc__dot" data-kind={kind} />
                        <span class="ui-awc__n">{countLabel(kind, counts()[kind], text())}</span>
                      </span>
                    )}
                  </For>
                </p>
              ) : null}
            </header>
            {items().length === 0 ? (
              <p class="ui-awc__empty">{text().empty}</p>
            ) : (
              <div class="ui-awc__rows">
                <ul class="ui-awc__list">
                  <For each={visible()} keyed={(item) => item.id}>
                    {row}
                  </For>
                </ul>
                {revealed().length > 0 ? (
                  <div class="ui-awc__extra" data-open={expanded() ? "" : undefined}>
                    <div class="ui-awc__extra-in" inert={!expanded()}>
                      <ul class="ui-awc__list">
                        <For each={revealed()} keyed={(item) => item.id}>
                          {row}
                        </For>
                      </ul>
                    </div>
                  </div>
                ) : null}
              </div>
            )}
            <footer class="ui-awc__foot">
              {revealed().length > 0 ? (
                <Button
                  unstyled
                  type="button"
                  class="ui-awc__more"
                  aria-expanded={expanded() ? "true" : "false"}
                  onClick={() => {
                    if (expanded()) {
                      setExpanded(false);
                      return;
                    }
                    revealing = true;
                    setExpanded(true);
                  }}
                >
                  {expanded() ? text().showLess : moreLabel()}
                  <ChevronIcon up={expanded()} />
                </Button>
              ) : null}
              <Button
                unstyled
                type="button"
                class="ui-awc__done-btn"
                aria-expanded="true"
                aria-controls={cardId}
                onClick={() => fold("divider")}
              >
                <CheckIcon />
                {text().gotIt}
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
