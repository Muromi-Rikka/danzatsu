"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatTokens } from "@danzatsu/agent-ui-core/lib/format";
import "@danzatsu/agent-ui-core/css/context-compaction/context-compaction.css";
import { Button } from "@danzatsu/agent-ui/button";

export type ContextEntryKind =
  | "system"
  | "tools"
  | "user"
  | "assistant"
  | "tool"
  | "file"
  | "summary";

export interface ContextApp {
  name: string;
  path?: string;
  icon?: ReactNode;
  color?: string;
  tile?: string;
}

export interface ContextEntry {
  id: string;
  kind: ContextEntryKind;
  label: string;
  tokens: number;
  replaces?: string[];
  before?: number;
  count?: number;
  apps?: ContextApp[];
  total?: number;
}

export interface ContextCompactionProps {
  entries: ContextEntry[];
  limit: number;
  threshold?: number;
  compacting?: string[];
  title?: string;
  model?: string;
  onCompact?: () => void;
  rows?: number;
  className?: string;
}

type Vars = CSSProperties & Record<string, string | number>;

const KIND_COLOR: Record<ContextEntryKind, string> = {
  system: "var(--ui-cpxc-k-system)",
  tools: "var(--ui-cpxc-k-tools)",
  user: "var(--ui-cpxc-k-user)",
  assistant: "var(--ui-cpxc-k-agent)",
  tool: "var(--ui-cpxc-k-tool)",
  file: "var(--ui-cpxc-k-file)",
  summary: "var(--ui-cpxc-k-summary)",
};

const KIND_WORD: Record<ContextEntryKind, string> = {
  system: "System prompt",
  tools: "Tool definitions",
  user: "You",
  assistant: "Agent",
  tool: "Tool result",
  file: "File",
  summary: "Summary",
};

const LEGEND: Array<{ key: ContextEntryKind; label: string }> = [
  { key: "user", label: "You" },
  { key: "assistant", label: "Agent" },
  { key: "tool", label: "Tools" },
  { key: "file", label: "Files" },
  { key: "summary", label: "Summary" },
];

/** Token label in the capture's own style: 3,200 → "3.2K", 200,000 → "200K". */
function tokens(n: number): string {
  return formatTokens(n).replace(/k$/, "K").replace(/m$/, "M");
}

function rowLabel(entry: ContextEntry, compacting: boolean): string {
  const label = (entry.label ?? "").trim() || KIND_WORD[entry.kind];
  const base = `${KIND_WORD[entry.kind]}, ${label}, ${tokens(entry.tokens)} tokens`;
  const held = entry.before !== undefined ? `${base}, was ${tokens(entry.before)}` : base;
  return compacting ? `${held}, being compacted` : held;
}

const FOLD_MS = 520;

interface FoldRow {
  entry: ContextEntry;
  slot: number;
}

interface Fold {
  id: string;
  slot: number;
  before: number;
  rows: FoldRow[];
  started: number;
}

const NO_IDS: string[] = [];

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The tiny 3×3 mark: one deterministic glyph per id, with at least the centre lit. */
function markBits(id: string, fallback = 0x1ff): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.codePointAt(index) ?? 0;
    hash = Math.imul(hash, 0x01000193);
  }
  const bits = hash & 0x1ff;
  return bits === 0 ? fallback : bits;
}

function extensionOf(label: string): string {
  const name = label.split(/[\\/]/).pop() ?? label;
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1, dot + 4).toUpperCase() : "";
}

const SYSTEM_GLYPH = (
  <svg
    className="ui-cpxc__glyph"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M15.5 12C15.5 13.933 13.933 15.5 12 15.5C10.067 15.5 8.5 13.933 8.5 12C8.5 10.067 10.067 8.5 12 8.5C13.933 8.5 15.5 10.067 15.5 12Z" />
    <path d="M21.011 14.0965C21.5329 13.9558 21.7939 13.8854 21.8969 13.7508C22 13.6163 22 13.3998 22 12.9669V11.0332C22 10.6003 22 10.3838 21.8969 10.2493C21.7938 10.1147 21.5329 10.0443 21.011 9.90358C19.0606 9.37759 17.8399 7.33851 18.3433 5.40087C18.4817 4.86799 18.5509 4.60156 18.4848 4.44529C18.4187 4.28902 18.2291 4.18134 17.8497 3.96596L16.125 2.98673C15.7528 2.77539 15.5667 2.66972 15.3997 2.69222C15.2326 2.71472 15.0442 2.90273 14.6672 3.27873C13.208 4.73448 10.7936 4.73442 9.33434 3.27864C8.95743 2.90263 8.76898 2.71463 8.60193 2.69212C8.43489 2.66962 8.24877 2.77529 7.87653 2.98663L6.15184 3.96587C5.77253 4.18123 5.58287 4.28891 5.51678 4.44515C5.45068 4.6014 5.51987 4.86787 5.65825 5.4008C6.16137 7.3385 4.93972 9.37763 2.98902 9.9036C2.46712 10.0443 2.20617 10.1147 2.10308 10.2492C2 10.3838 2 10.6003 2 11.0332V12.9669C2 13.3998 2 13.6163 2.10308 13.7508C2.20615 13.8854 2.46711 13.9558 2.98902 14.0965C4.9394 14.6225 6.16008 16.6616 5.65672 18.5992C5.51829 19.1321 5.44907 19.3985 5.51516 19.5548C5.58126 19.7111 5.77092 19.8188 6.15025 20.0341L7.87495 21.0134C8.24721 21.2247 8.43334 21.3304 8.6004 21.3079C8.76746 21.2854 8.95588 21.0973 9.33271 20.7213C10.7927 19.2644 13.2088 19.2643 14.6689 20.7212C15.0457 21.0973 15.2341 21.2853 15.4012 21.3078C15.5682 21.3303 15.7544 21.2246 16.1266 21.0133L17.8513 20.034C18.2307 19.8187 18.4204 19.711 18.4864 19.5547C18.5525 19.3984 18.4833 19.132 18.3448 18.5991C17.8412 16.6616 19.0609 14.6226 21.011 14.0965Z" />
  </svg>
);

const TOOLS_GLYPH = (
  <svg
    className="ui-cpxc__glyph"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M20.3584 13.3567C19.1689 14.546 16.9308 14.4998 13.4992 14.4998C11.2914 14.4998 9.50138 12.7071 9.50024 10.4993C9.50024 7.07001 9.454 4.83065 10.6435 3.64138C11.8329 2.45212 12.3583 2.50027 17.6274 2.50027C18.1366 2.49809 18.3929 3.11389 18.0329 3.47394L15.3199 6.18714C14.6313 6.87582 14.6294 7.99233 15.3181 8.68092C16.0068 9.36952 17.1234 9.36959 17.8122 8.68109L20.5259 5.96855C20.886 5.60859 21.5019 5.86483 21.4997 6.37395C21.4997 11.6422 21.5479 12.1675 20.3584 13.3567Z" />
    <path d="M13.5 14.5L7.32842 20.6716C6.22386 21.7761 4.433 21.7761 3.32843 20.6716C2.22386 19.567 2.22386 17.7761 3.32843 16.6716L9.5 10.5" />
    <path d="M5.50896 18.5H5.5" />
  </svg>
);

const PERSON_GLYPH = (
  <svg
    className="ui-cpxc__glyph"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M12 11.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />
    <path d="M4.5 20.5c0-3.6 3.4-6 7.5-6s7.5 2.4 7.5 6" />
  </svg>
);

const AGENT_GLYPH = (
  <svg
    className="ui-cpxc__glyph"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M20.5 12.5c0 3.9-3.8 7-8.5 7-1 0-2-.1-2.9-.4L4 21l1.3-3.6C3.9 16.1 3 14.4 3 12.5c0-3.9 3.8-7 8.5-7s9 3.1 9 7Z" />
  </svg>
);

const TOOL_GLYPH = (
  <svg
    className="ui-cpxc__glyph"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M4 7.5 8.5 12 4 16.5" />
    <path d="M12 19h8" />
  </svg>
);

function Mark({ bits, busy }: { bits: number; busy?: boolean }) {
  return (
    <span className="ui-cpxc__mark" data-busy={busy ? "" : undefined} aria-hidden="true">
      {Array.from({ length: 9 }, (_, cell) => (
        <i
          key={cell}
          data-on={(bits >> cell) & 1 ? "" : undefined}
          style={{ animationDelay: `${cell * 60}ms` }}
        />
      ))}
    </span>
  );
}

function AppGlyph({ app }: { app: ContextApp }) {
  if (app.icon) return <>{app.icon}</>;
  if (app.path) {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={app.path} fill="currentColor" />
      </svg>
    );
  }
  return <span className="ui-cpxc__app-letter">{(app.tile ?? app.name).slice(0, 1)}</span>;
}

function EntryIcon({ entry }: { entry: ContextEntry }) {
  switch (entry.kind) {
    case "system":
      return <span className="ui-cpxc__icon">{SYSTEM_GLYPH}</span>;
    case "tools":
      return <span className="ui-cpxc__icon">{TOOLS_GLYPH}</span>;
    case "user":
      return (
        <span className="ui-cpxc__icon" data-person="">
          {PERSON_GLYPH}
        </span>
      );
    case "assistant":
      return (
        <span className="ui-cpxc__icon" data-person="">
          {AGENT_GLYPH}
        </span>
      );
    case "tool":
      return <span className="ui-cpxc__icon">{TOOL_GLYPH}</span>;
    case "file": {
      const extension = extensionOf(entry.label);
      return (
        <span className="ui-cpxc__icon">
          <svg className="ui-cpxc__doc" viewBox="0 0 16 20" aria-hidden="true">
            <path className="ui-cpxc__doc-page" d="M2 .5h7.6L14 4.9v14.6H2Z" />
            <path className="ui-cpxc__doc-fold" d="M9.6.5v4.4H14" />
            {extension ? (
              <text
                className="ui-cpxc__doc-ext"
                x="8"
                y="15"
                fontSize="5.4"
                textAnchor="middle"
                fill="currentColor"
              >
                {extension}
              </text>
            ) : null}
          </svg>
        </span>
      );
    }
    case "summary":
      return (
        <span className="ui-cpxc__icon">
          <Mark bits={markBits(entry.id)} />
        </span>
      );
  }
}

function focusVisible(element: HTMLElement): boolean {
  try {
    return element.matches(":focus-visible");
  } catch {
    return true;
  }
}

/* oxlint-disable jsx-a11y/role-supports-aria-props -- the context rows are disclosure buttons rendered as list items */
export function ContextCompaction({
  entries,
  limit,
  threshold = 0.8,
  compacting,
  title = "Context",
  model,
  onCompact,
  rows = 7,
  className,
}: ContextCompactionProps) {
  const autoId = useId();
  const titleId = `${autoId}-title`;
  const busy = compacting ?? NO_IDS;
  const busyIds = useMemo(() => new Set(busy), [busy]);

  const [pinned, setPinned] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [folds, setFolds] = useState<Fold[]>([]);
  const [clock, setClock] = useState(0);
  const [note, setNote] = useState("");
  const rowNodes = useRef<Array<HTMLLIElement | null>>([]);
  const listRef = useRef<HTMLUListElement>(null);
  const previousEntries = useRef(entries);

  const lastIndex = Math.max(0, entries.length - 1);
  const chosenIndex = activeId === null ? -1 : entries.findIndex((entry) => entry.id === activeId);
  const activeIndex = chosenIndex >= 0 ? chosenIndex : lastIndex;
  const candidate = hovered ?? focused;
  const candidateEntry = candidate ? entries.find((entry) => entry.id === candidate) : undefined;
  const candidateCard = Boolean(
    candidateEntry &&
    (candidateEntry.apps?.length ||
      (candidateEntry.kind === "summary" && !folds.some((fold) => fold.id === candidate))),
  );
  const openCard = pinned ?? (candidateCard ? candidate : null);
  const lit = hovered ?? focused;
  const busyCount = busy.length;
  const tailId = entries[entries.length - 1]?.id;

  useEffect(() => {
    if (!tailId) return;
    const list = listRef.current;
    if (!list || typeof list.scrollTo !== "function") return;
    list.scrollTo({ top: list.scrollHeight, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }, [tailId]);

  useEffect(() => {
    if (busyCount === 0) return;
    const list = listRef.current;
    if (!list || typeof list.scrollTo !== "function") return;
    list.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }, [busyCount]);

  useEffect(() => {
    if (pinned === null) return undefined;
    const close = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (rowNodes.current.some((node) => node?.contains(target))) return;
      setPinned(null);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [pinned]);

  // Rows that a summary folds away: keep them for one beat so the ghosts can slide into it.
  // react-doctor-disable-next-line effect-needs-cleanup -- every handle is tracked and cleared on unmount.
  useEffect(() => {
    const before = previousEntries.current;
    previousEntries.current = entries;
    if (prefersReducedMotion()) return;
    const added: Fold[] = [];
    for (const entry of entries) {
      if (entry.kind !== "summary" || !entry.replaces?.length) continue;
      if (before.some((previous) => previous.id === entry.id)) continue;
      const gone: FoldRow[] = [];
      const slots: number[] = [];
      for (const id of entry.replaces) {
        const slot = before.findIndex((previous) => previous.id === id);
        if (slot < 0) continue;
        slots.push(slot);
        gone.push({ entry: before[slot]!, slot });
      }
      if (!gone.length) continue;
      added.push({
        id: entry.id,
        slot: Math.min(...slots),
        before: entry.before ?? gone.reduce((sum, row) => sum + row.entry.tokens, 0),
        rows: gone,
        started: performance.now(),
      });
    }
    if (!added.length) return;
    // Deferred a frame so the ghosts start from the rows as they landed, not mid-render.
    const timers: number[] = [];
    const start = window.setTimeout(() => {
      setFolds((current) => [...current, ...added]);
      timers.push(
        window.setTimeout(() => {
          setFolds((current) =>
            current.filter((fold) => !added.some((next) => next.id === fold.id)),
          );
          setNote(
            added
              .map(
                (fold) =>
                  `Compacted ${fold.rows.length} ${fold.rows.length === 1 ? "entry" : "entries"}, ${tokens(fold.before)} to ${tokens(entries.find((entry) => entry.id === fold.id)?.tokens ?? 0)} tokens`,
              )
              .join(" "),
          );
        }, FOLD_MS + 40),
      );
    }, 0);
    timers.push(start);
    return () => {
      for (const id of timers) window.clearTimeout(id);
    };
  }, [entries]);

  useEffect(() => {
    if (!folds.length) return;
    let frame = 0;
    const tick = () => {
      setClock(performance.now());
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [folds.length]);

  const progressOf = (fold: Fold) => {
    if (!clock) return 0;
    const linear = Math.min(1, Math.max(0, (clock - fold.started) / FOLD_MS));
    return linear * linear * (3 - 2 * linear);
  };

  // Every slice as wide as its tokens; a fold squeezes the replaced ones into the summary.
  const bar = useMemo(() => {
    const items: Array<{ key: string; entry: ContextEntry; value: number }> = [];
    for (const entry of entries) {
      const fold = folds.find((next) => next.id === entry.id);
      if (!fold) {
        items.push({ key: entry.id, entry, value: entry.tokens });
        continue;
      }
      const progress = progressOf(fold);
      for (const row of fold.rows) {
        items.push({
          key: `${fold.id}:${row.entry.id}`,
          entry: row.entry,
          value: row.entry.tokens * (1 - progress),
        });
      }
      items.push({
        key: entry.id,
        entry,
        value: fold.before + (entry.tokens - fold.before) * progress,
      });
    }
    return items;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, folds, clock, limit]);

  const shown = Math.round(bar.reduce((sum, item) => sum + item.value, 0));
  const ratio = limit > 0 ? shown / limit : 0;
  const over = ratio >= threshold;
  const left = Math.max(0, limit - shown);
  const percent = Math.min(999, Math.round(ratio * 100));

  const held = useMemo(() => {
    const map = new Map<string, ContextEntry>();
    for (const fold of folds) for (const row of fold.rows) map.set(row.entry.id, row.entry);
    for (const entry of entries) map.set(entry.id, entry);
    return map;
  }, [entries, folds]);

  const move = (delta: number) => {
    const next = Math.max(0, Math.min(entries.length - 1, activeIndex + delta));
    setActiveId(entries[next]?.id ?? null);
    rowNodes.current[next]?.focus();
  };

  const onListKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const row = target.closest(".ui-cpxc__row");
    if (!row) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      move(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      move(-1);
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveId(entries[0]?.id ?? null);
      rowNodes.current[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      const last = entries.length - 1;
      setActiveId(entries[last]?.id ?? null);
      rowNodes.current[last]?.focus();
    } else if (event.key === "Escape") {
      setPinned(null);
      setHovered(null);
      setFocused(null);
      if (row instanceof HTMLElement) row.blur();
    }
  };

  const footer = onCompact ? (
    <footer className="ui-cpxc__foot">
      <span className="ui-cpxc__legend" aria-hidden="true">
        {LEGEND.map((item) => (
          <span
            key={item.key}
            className="ui-cpxc__key"
            style={{ "--ui-cpxc-c": KIND_COLOR[item.key] } as Vars}
          >
            <span className="ui-cpxc__swatch" />
            {item.label}
          </span>
        ))}
      </span>
      <Button
        unstyled
        type="button"
        className="ui-cpxc__btn"
        onClick={onCompact}
        disabled={busy.length > 0}
      >
        Compact now
      </Button>
    </footer>
  ) : null;

  return (
    <section
      className={cn("ui-cpxc", className)}
      aria-labelledby={titleId}
      style={{ "--ui-cpxc-rows": Math.max(1, Math.round(rows) || 7) } as Vars}
    >
      <header className="ui-cpxc__bar">
        <span className="ui-cpxc__title" id={titleId} dir="auto">
          {title}
        </span>
        {model ? (
          <span className="ui-cpxc__model" dir="auto">
            {model}
          </span>
        ) : null}
        <span className="ui-cpxc__state">
          {busy.length > 0 ? (
            <span className="ui-cpxc__badge" data-tone="busy">
              <Mark bits={0x1ff} busy />
              Compacting {busy.length}
            </span>
          ) : over ? (
            <span className="ui-cpxc__badge" data-tone="warn">
              Near the limit
            </span>
          ) : null}
          <span className="ui-cpxc__pct" data-over={over ? "" : undefined}>
            {percent}%
          </span>
        </span>
      </header>

      <div
        className="ui-cpxc__meter"
        role="meter"
        aria-label="Context used"
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={Math.round(Math.min(shown, limit))}
        aria-valuetext={`${tokens(shown)} of ${tokens(limit)} tokens`}
      >
        <div className="ui-cpxc__track">
          {bar.map((item) => (
            <span
              key={item.key}
              className="ui-cpxc__slice"
              data-on={lit === item.entry.id ? "" : undefined}
              data-dim={lit && lit !== item.entry.id ? "" : undefined}
              data-going={busyIds.has(item.entry.id) ? "" : undefined}
              data-fold={folds.some((fold) => fold.id === item.entry.id) ? "" : undefined}
              style={
                {
                  "--ui-cpxc-c": KIND_COLOR[item.entry.kind],
                  width: `${limit > 0 ? Math.min(100, Math.max(0, (item.value / limit) * 100)) : 0}%`,
                } as Vars
              }
              onPointerEnter={() => setHovered(item.entry.id)}
              onPointerLeave={() =>
                setHovered((current) => (current === item.entry.id ? null : current))
              }
            />
          ))}
        </div>
        <span
          className="ui-cpxc__mark-line"
          aria-hidden="true"
          style={{ left: `${threshold * 100}%` }}
        />
      </div>

      <div className="ui-cpxc__meta">
        <span>
          <b>{tokens(shown)}</b> of {tokens(limit)}
        </span>
        <span className="ui-cpxc__meta-end">
          {shown >= limit
            ? "Full"
            : `${tokens(left)} left · compacts at ${tokens(threshold * limit)}`}
        </span>
      </div>

      <ul
        ref={listRef}
        className="ui-cpxc__list"
        aria-label="Entries in the context"
        onKeyDown={onListKeyDown}
      >
        {entries.length === 0 ? (
          <li className="ui-cpxc__empty">Nothing in the context yet</li>
        ) : null}
        {entries.map((entry, index) => {
          const fold = folds.find((next) => next.id === entry.id);
          const hasCard = Boolean(entry.apps?.length) || (entry.kind === "summary" && !fold);
          const open = openCard === entry.id;
          const progress = fold ? progressOf(fold) : 0;
          const value = fold ? fold.before + (entry.tokens - fold.before) * progress : entry.tokens;
          const apps = entry.apps ?? [];
          const total = entry.total ?? apps.length;
          const label = (entry.label ?? "").trim() || KIND_WORD[entry.kind];
          const count = entry.count ?? entry.replaces?.length ?? 0;
          const before = entry.before ?? 0;
          const ghosts = (entry.replaces ?? []).flatMap((id) => {
            const item = held.get(id);
            return item ? [item] : [];
          });
          return (
            <li
              key={entry.id}
              ref={(node) => {
                rowNodes.current[index] = node;
              }}
              className="ui-cpxc__row"
              data-id={entry.id}
              data-kind={entry.kind}
              data-card={hasCard ? "" : undefined}
              data-on={lit === entry.id ? "" : undefined}
              data-going={busyIds.has(entry.id) ? "" : undefined}
              data-fold={fold ? "" : undefined}
              tabIndex={index === activeIndex ? 0 : -1}
              aria-label={rowLabel(entry, busyIds.has(entry.id))}
              aria-expanded={hasCard ? open : undefined}
              style={{ "--ui-cpxc-c": KIND_COLOR[entry.kind] } as Vars}
              onFocus={(event) => {
                setActiveId(entry.id);
                if (focusVisible(event.currentTarget)) setFocused(entry.id);
              }}
              onBlur={() => setFocused((current) => (current === entry.id ? null : current))}
              onKeyDown={(event) => {
                if (!hasCard || (event.key !== "Enter" && event.key !== " ")) return;
                event.preventDefault();
                setPinned((current) => (current === entry.id ? null : entry.id));
              }}
              onPointerEnter={() => setHovered(entry.id)}
              onPointerLeave={() =>
                setHovered((current) => (current === entry.id ? null : current))
              }
              onClick={() => {
                if (!hasCard) return;
                setPinned((current) => (current === entry.id ? null : entry.id));
              }}
            >
              <span className="ui-cpxc__line">
                <EntryIcon entry={entry} />
                <span className="ui-cpxc__label" dir="auto" title={hasCard ? undefined : label}>
                  {label}
                </span>
                {apps.length > 0 ? (
                  <span className="ui-cpxc__apps" aria-hidden="true">
                    {apps.slice(0, 3).map((app) => (
                      <span
                        key={app.name}
                        className="ui-cpxc__app"
                        style={app.color ? { background: app.color } : undefined}
                      >
                        <AppGlyph app={app} />
                      </span>
                    ))}
                    {total > apps.length ? (
                      <span className="ui-cpxc__app-more">+{total - apps.length}</span>
                    ) : null}
                  </span>
                ) : null}
                {entry.kind === "summary" && entry.before !== undefined ? (
                  <span className="ui-cpxc__was">
                    <s>{tokens(entry.before)}</s>
                  </span>
                ) : null}
                <span className="ui-cpxc__tokens">{tokens(value)}</span>
              </span>

              {fold ? (
                <span className="ui-cpxc__ghosts" aria-hidden="true">
                  {fold.rows.map((row) => (
                    <span
                      key={row.entry.id}
                      className="ui-cpxc__ghost"
                      style={{
                        position: "absolute",
                        top: 0,
                        left: 0,
                        right: 0,
                        transform: `translateY(${(row.slot - fold.slot) * 32 * (1 - progress)}px)`,
                        opacity: 1 - progress,
                      }}
                    >
                      <span className="ui-cpxc__line">
                        <EntryIcon entry={row.entry} />
                        <span className="ui-cpxc__label" dir="auto">
                          {row.entry.label}
                        </span>
                        <span className="ui-cpxc__tokens">{tokens(row.entry.tokens)}</span>
                      </span>
                    </span>
                  ))}
                </span>
              ) : null}

              {open && hasCard ? (
                <div
                  className="ui-cpxc__card"
                  role="tooltip"
                  style={{ "--ui-cpxc-c": KIND_COLOR[entry.kind] } as Vars}
                >
                  {entry.kind === "summary" ? (
                    <>
                      <span className="ui-cpxc__card-head">
                        <span className="ui-cpxc__card-title">
                          {count > 0
                            ? `${count} ${count === 1 ? "entry" : "entries"} in one summary`
                            : "Summary"}
                        </span>
                        {before > 0 ? (
                          <span className="ui-cpxc__card-meta">
                            {tokens(before)} → {tokens(entry.tokens)}
                          </span>
                        ) : null}
                      </span>
                      {ghosts.length > 0 ? (
                        <ul className="ui-cpxc__card-list">
                          {ghosts.slice(0, 8).map((row) => (
                            <li
                              key={row.id}
                              style={{ "--ui-cpxc-c": KIND_COLOR[row.kind] } as Vars}
                            >
                              <EntryIcon entry={row} />
                              <span className="ui-cpxc__card-name">
                                {(row.label ?? "").trim() || KIND_WORD[row.kind]}
                              </span>
                              <span className="ui-cpxc__card-num">{tokens(row.tokens)}</span>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                      {ghosts.length > 8 ? (
                        <span className="ui-cpxc__card-more">and {ghosts.length - 8} more</span>
                      ) : null}
                    </>
                  ) : (
                    <>
                      <span className="ui-cpxc__card-head">
                        <span className="ui-cpxc__card-title">{label}</span>
                        <span className="ui-cpxc__card-meta">{tokens(entry.tokens)} tokens</span>
                      </span>
                      <ul className="ui-cpxc__card-apps">
                        {apps.slice(0, 24).map((app) => (
                          <li key={app.name}>
                            <span className="ui-cpxc__app-icon">
                              <AppGlyph app={app} />
                            </span>
                            <span className="ui-cpxc__card-name">{app.name}</span>
                          </li>
                        ))}
                      </ul>
                      {Math.max(apps.length, total) > Math.min(apps.length, 24) ? (
                        <span className="ui-cpxc__card-more">
                          and {Math.max(apps.length, total) - Math.min(apps.length, 24)} more
                        </span>
                      ) : null}
                    </>
                  )}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      {footer}

      <span className="ui-cpxc__sr" role="status" aria-live="polite">
        {note}
      </span>
    </section>
  );
}
