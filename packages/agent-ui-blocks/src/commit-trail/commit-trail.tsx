"use client";

import {
  Fragment,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useNow } from "../lib/now";
import { useChange } from "../lib/use-change";
import { withVars } from "../lib/css";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@danzatsu/agent-ui/dropdown-menu";
import "@danzatsu/agent-ui-core/css/commit-trail/commit-trail.css";
import { Button } from "@danzatsu/agent-ui/button";

export interface TrackAuthor {
  name: string;
  agent?: boolean;
  color?: string;
  avatar?: React.ReactNode;
}

export interface TrackCommit {
  id: string;
  message: string;
  author: TrackAuthor;
  coAuthor?: TrackAuthor;
  time?: number | Date | string;
  tag?: string;
  kind?: string;
  files?: number;
  added?: number;
  removed?: number;
  body?: string;
  commits?: TrackCommit[];
  pending?: boolean;
}

export interface CommitTrailLabels {
  title: string;
  empty: string;
  committing: string;
  untitled: string;
  copy: string;
  copied: string;
  with: string;
  now: string;
  switchBranch: string;
  file: string;
  branch: string;
  commits: (n: number) => string;
  files: (n: number) => string;
  landed: (who: string, message: string) => string;
}

export interface CommitTrailProps {
  commits: TrackCommit[];
  refs?: Record<string, string>;
  kinds?: Record<string, { label?: string; color?: string }>;
  branches?: string[];
  branch?: string;
  defaultBranch?: string;
  onBranchChange?: (branch: string) => void;
  open?: string | null;
  defaultOpen?: string | null;
  onOpenChange?: (id: string | null) => void;
  expanded?: string[];
  defaultExpanded?: string[];
  onExpandedChange?: (ids: string[]) => void;
  hasMore?: boolean;
  maxHeight?: number;
  locale?: string;
  labels?: Partial<CommitTrailLabels>;
  className?: string;
}

const KIND_LABELS: Record<string, string> = {
  feat: "Feature",
  fix: "Fix",
  refactor: "Refactor",
  perf: "Perf",
  docs: "Docs",
  test: "Tests",
  chore: "Chore",
  release: "Release",
  merge: "Merge",
};

const KIND_VARS = new Set(Object.keys(KIND_LABELS));

const DEFAULT_LABELS: CommitTrailLabels = {
  title: "Commits",
  empty: "No commits yet",
  committing: "Committing",
  untitled: "No message",
  copy: "Copy hash",
  copied: "Copied",
  with: "with",
  now: "now",
  switchBranch: "Switch branch",
  file: "File",
  branch: "Branch",
  commits: (n) => `${n} ${n === 1 ? "commit" : "commits"}`,
  files: (n) => `${n} ${n === 1 ? "file" : "files"}`,
  landed: (who, message) => `${who} committed: ${message}`,
};

const NO_EXPANDED: string[] = [];
const NO_BRANCHES: string[] = [];

function stampOf(time: TrackCommit["time"]): number | null {
  if (time === undefined) return null;
  if (time instanceof Date) return time.getTime();
  if (typeof time === "number") return Number.isFinite(time) ? time : null;
  if (typeof time === "string" && /^\d{4}-\d{2}-\d{2}/.test(time)) {
    const parsed = Date.parse(time);
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
}

function ago(ms: number, nowWord: string): string {
  const total = Math.max(0, ms / 1_000);
  if (total < 45) return nowWord;
  const minutes = Math.round(total / 60);
  if (minutes < 60) return `${Math.max(1, minutes)}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  if (days < 30) return `${Math.floor(days / 7)}w`;
  if (days < 365) return `${Math.floor(days / 30)}mo`;
  return `${Math.floor(days / 365)}y`;
}

function fullDate(ms: number, locale: string): string {
  return new Date(ms).toLocaleString(locale, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function normalizeCommits(commits: TrackCommit[], depth = 0): TrackCommit[] {
  return (Array.isArray(commits) ? commits : [])
    .filter(
      (commit) =>
        commit !== null &&
        typeof commit === "object" &&
        typeof commit.id === "string" &&
        commit.id.length > 0,
    )
    .map((commit) => {
      const next = Object.assign({}, commit);
      next.message = (commit.message ?? "").replace(/\s+/g, " ").trim();
      next.author =
        commit.author && typeof commit.author === "object"
          ? Object.assign({}, commit.author, { name: (commit.author.name ?? "").trim() })
          : { name: "" };
      next.commits = depth === 0 ? normalizeCommits(commit.commits ?? [], 1) : undefined;
      return next;
    });
}

const isFile = (name: string) => /\.[a-z0-9]{1,6}$/i.test(name);
const plain = (message: string) => message.replaceAll("`", "");

function useTouch(): boolean {
  const [touch, setTouch] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const query = window.matchMedia("(hover: none) and (pointer: coarse)");
    const update = () => setTouch(query.matches);
    update();
    query.addEventListener?.("change", update);
    return () => query.removeEventListener?.("change", update);
  }, []);
  return touch;
}

/** One row of trail after `index`, stopping at the next pending, open or expanded row. */
function rowsAfter(
  list: TrackCommit[],
  index: number,
  openBranches: string[],
  openId: string | null,
): number {
  let rows = 0;
  for (let at = index + 1; at < list.length && rows < 1; at += 1) {
    rows += 1;
    const commit = list[at]!;
    if (
      commit.pending ||
      ((commit.commits?.length ?? 0) > 0 && openBranches.includes(commit.id)) ||
      openId === commit.id
    ) {
      break;
    }
  }
  return rows;
}

function CaretIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="12"
      height="12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16">
      <path d="M5 8.3L7 10.2L11 6" pathLength={1} />
    </svg>
  );
}

function RunningIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16">
      <circle className="ui-cmtc__track" cx="8" cy="8" r="6.25" />
      <circle className="ui-cmtc__arc" cx="8" cy="8" r="6.25" />
    </svg>
  );
}

function RefIcon({ file }: { file: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="11"
      height="11"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {file ? (
        <>
          <path d="M8 7L16 7" />
          <path d="M8 11L12 11" />
          <path d="M13 21.5V21C13 18.1716 13 16.7574 13.8787 15.8787C14.7574 15 16.1716 15 19 15H19.5M20 13.3431V10C20 6.22876 20 4.34315 18.8284 3.17157C17.6569 2 15.7712 2 12 2C8.22877 2 6.34315 2 5.17157 3.17157C4 4.34314 4 6.22876 4 10L4 14.5442C4 17.7892 4 19.4117 4.88607 20.5107C5.06508 20.7327 5.26731 20.9349 5.48933 21.1139C6.58831 22 8.21082 22 11.4558 22C12.1614 22 12.5141 22 12.8372 21.886C12.9044 21.8623 12.9702 21.835 13.0345 21.8043C13.3436 21.6564 13.593 21.407 14.0919 20.9081L18.8284 16.1716C19.4065 15.5935 19.6955 15.3045 19.8478 14.9369C20 14.5694 20 14.1606 20 13.3431Z" />
        </>
      ) : (
        <>
          <path d="M7 19H13C15.8284 19 17.2426 19 18.1213 18.1213C19 17.2426 19 15.8284 19 13V10M19 10C19.7002 10 21.0085 11.9943 21.5 12.5M19 10C18.2998 10 16.9915 11.9943 16.5 12.5" />
          <path d="M5 7L5 17" />
          <path d="M7 5a2 2 0 1 1-4 0a2 2 0 1 1 4 0" />
          <path d="M21 5a2 2 0 1 1-4 0a2 2 0 1 1 4 0" />
          <path d="M7 19a2 2 0 1 1-4 0a2 2 0 1 1 4 0" />
        </>
      )}
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="13"
      height="13"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7.5 14.5C7.5 11.2002 7.5 9.55025 8.52513 8.52513C9.55025 7.5 11.2002 7.5 14.5 7.5C17.7998 7.5 19.4497 7.5 20.4749 8.52513C21.5 9.55025 21.5 11.2002 21.5 14.5C21.5 17.7998 21.5 19.4497 20.4749 20.4749C19.4497 21.5 17.7998 21.5 14.5 21.5C11.2002 21.5 9.55025 21.5 8.52513 20.4749C7.5 19.4497 7.5 17.7998 7.5 14.5Z" />
      <path d="M7.5 16.5C6.10355 16.5 5.40533 16.5 4.84402 16.3036C3.83866 15.9518 3.0482 15.1613 2.69641 14.156C2.5 13.5947 2.5 12.8964 2.5 11.5V9.5C2.5 6.20017 2.5 4.55025 3.52513 3.52513C4.55025 2.5 6.20017 2.5 9.5 2.5H11.5C12.8964 2.5 13.5947 2.5 14.156 2.69641C15.1613 3.0482 15.9518 3.83866 16.3036 4.84402C16.5 5.40533 16.5 6.10355 16.5 7.5" />
    </svg>
  );
}

function TickIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="12"
      height="12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12.5L9.5 17L19 7" />
    </svg>
  );
}

const CELLS = [0, 1, 2, 3, 4, 5, 6, 7, 8];

/** The 3×3 pixel glyph an agent gets before its name — deterministic per name. */
function AgentMark({ name, color }: { name: string; color?: string }) {
  const bits = markBits(name);
  return (
    <span
      className="ui-cmtc__mark"
      aria-hidden="true"
      style={color ? withVars({ "--ui-cmtc-mark": color }) : undefined}
    >
      {CELLS.map((cell) => (
        <i key={cell} data-on={bits[cell] ? "" : undefined} />
      ))}
    </span>
  );
}

/** The chunk's name hash: a 31-multiply seed retried until at least five cells light. */
function markBits(name: string): number[] {
  let seed = 0;
  for (const character of name) seed = (seed * 31 + character.charCodeAt(0)) >>> 0 || 0;
  for (let attempt = 0; attempt < 64; attempt += 1) {
    const value = (seed >> ((attempt % 26) & 63)) & 63;
    const cells = [0, 1, 2].flatMap((bit) => {
      const on = (value >> (bit * 2)) & 1;
      return [on, (value >> (bit * 2 + 1)) & 1, on];
    });
    if (cells.filter(Boolean).length >= 5) return cells;
    seed = (seed * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1];
}

/** The light that runs up the last stretch of trail into a commit still being written. */
function Spark({ rows, row }: { rows: number; row: number }) {
  if (rows < 1) return null;
  const span = rows * row - 8;
  const d = `M9 ${span} V0`;
  return (
    <svg
      className="ui-cmtc__spark"
      viewBox={`0 0 28 ${span}`}
      width="28"
      height={span}
      aria-hidden="true"
      style={withVars({ "--len": span, "--tail": 28 })}
    >
      {Array.from({ length: 14 }, (_, slice) => (
        <path
          key={`${span}-${14 - slice}`}
          d={d}
          className="ui-cmtc__slice"
          style={withVars({
            "--k": (14 - slice) * 2,
            opacity: (slice + 1) / 14,
            strokeDasharray: "2 9999",
          })}
        />
      ))}
    </svg>
  );
}

type RefTip = { name: string; file: boolean; top: number; left: number; below: boolean };

function personOf(author: TrackAuthor) {
  return (
    <span
      className="ui-cmtc__name"
      style={author.color ? withVars({ "--ui-cmtc-mark": author.color }) : undefined}
    >
      {author.agent ? (
        <AgentMark name={author.name} />
      ) : author.avatar ? (
        <span className="ui-cmtc__icon" aria-hidden="true">
          {author.avatar}
        </span>
      ) : null}
      {author.name}
    </span>
  );
}

export function CommitTrail({
  commits,
  refs,
  kinds,
  branches = NO_BRANCHES,
  branch,
  defaultBranch,
  onBranchChange,
  open,
  defaultOpen = null,
  onOpenChange,
  expanded,
  defaultExpanded = NO_EXPANDED,
  onExpandedChange,
  hasMore,
  maxHeight,
  locale = "en-US",
  labels,
  className,
}: CommitTrailProps) {
  const uid = useId();
  const words = useMemo(() => ({ ...DEFAULT_LABELS, ...labels }), [labels]);
  const [currentBranch, setBranch] = useChange(
    branch,
    defaultBranch ?? branches[0] ?? "",
    onBranchChange,
  );
  const [openId, setOpen] = useChange<string | null>(open, defaultOpen, onOpenChange);
  const [openBranches, setOpenBranches] = useChange(expanded, defaultExpanded, onExpandedChange);
  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [tip, setTip] = useState<RefTip | null>(null);
  const [landed, setLanded] = useState("");
  const [entered, setEntered] = useState<string[]>([]);
  const seenIds = useRef<Set<string> | null>(null);
  const seenBranch = useRef(currentBranch);
  const touch = useTouch();
  const clock = useNow(true);
  const branchButton = useRef<HTMLButtonElement | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);
  const tipTimer = useRef<number | null>(null);
  const copyTimer = useRef<number | null>(null);

  const items = useMemo(() => normalizeCommits(commits), [commits]);
  const total = items.reduce(
    (sum, commit) =>
      sum + (commit.pending ? 0 : 1) + (commit.commits?.filter((sub) => !sub.pending).length ?? 0),
    0,
  );
  const pendingIds = items.filter((commit) => commit.pending).map((commit) => commit.id);
  const pendingKey = pendingIds.join("|");
  const seenPending = useRef<string[]>(pendingIds);

  useEffect(() => {
    const previous = seenBranch.current === currentBranch ? seenIds.current : null;
    const ids = items.map((commit) => commit.id);
    const added = previous ? ids.filter((id) => !previous.has(id)) : [];
    seenIds.current = new Set(ids);
    seenBranch.current = currentBranch;
    if (added.length === 0) return undefined;
    /* eslint-disable react/set-state-in-effect */
    setEntered(added);
    /* eslint-enable react/set-state-in-effect */
    const timer = window.setTimeout(() => setEntered([]), 1_500);
    return () => window.clearTimeout(timer);
  }, [items, currentBranch]);

  useEffect(() => {
    /* oxlint is blind to the ref-based diff below: the ref holds the previous
       render's pending set, which is exactly the change this effect reacts to. */
    /* eslint-disable react/exhaustive-effect-dependencies */
    const still = new Set(pendingIds);
    const landedIds = seenPending.current.filter((id) => !still.has(id));
    seenPending.current = pendingIds;
    if (landedIds.length === 0) return undefined;
    const commit = items.find((item) => item.id === landedIds[0]);
    if (commit) setLanded(words.landed(commit.author.name, plain(commit.message)));
    /* eslint-enable react/exhaustive-effect-dependencies */
    // The pending set is the trigger; commit data is read from the same render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingKey, items]);

  useEffect(() => {
    return () => {
      if (tipTimer.current !== null) window.clearTimeout(tipTimer.current);
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    };
  }, []);

  useEffect(() => {
    const el = tipRef.current;
    if (!tip || !el) return undefined;
    if (typeof el.showPopover === "function") {
      try {
        el.showPopover();
      } catch {
        /* the top layer is a nicety, not a requirement */
      }
    }
    return () => {
      if (typeof el.hidePopover === "function") {
        try {
          el.hidePopover();
        } catch {
          /* already closed */
        }
      }
    };
  }, [tip]);

  const kindOf = (kind?: string): { label: string; css: string } | null => {
    if (!kind) return null;
    const key = kind.trim().toLowerCase();
    const custom = kinds?.[key];
    const label = custom?.label ?? KIND_LABELS[key] ?? kind;
    const css =
      custom?.color ?? (KIND_VARS.has(key) ? `var(--ui-cmtc-kind-${key})` : "var(--ui-cmtc-muted)");
    return { label, css };
  };

  const authorLabel = (commit: TrackCommit) =>
    commit.coAuthor
      ? `${commit.author.name} ${words.with} ${commit.coAuthor.name}`
      : commit.author.name;

  const timeLabel = (commit: TrackCommit): { rel: string; full: string | null } => {
    const stamp = stampOf(commit.time);
    if (stamp === null) {
      return { rel: typeof commit.time === "string" ? commit.time : "", full: null };
    }
    return { rel: ago(clock - stamp, words.now), full: fullDate(stamp, locale) };
  };

  const toggleBranch = (commit: TrackCommit) => {
    const has = openBranches.includes(commit.id);
    setOpenBranches(
      has ? openBranches.filter((id) => id !== commit.id) : [...openBranches, commit.id],
    );
  };

  const toggle = (commit: TrackCommit) => {
    if ((commit.commits?.length ?? 0) > 0) {
      toggleBranch(commit);
      return;
    }
    setOpen(openId === commit.id ? null : commit.id);
  };

  const copyHash = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopied(id);
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(null), 1600);
    } catch {
      setCopied(null);
    }
  };

  const showTip = (event: ReactPointerEvent<HTMLElement>, name: string, file: boolean) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (tipTimer.current !== null) window.clearTimeout(tipTimer.current);
    tipTimer.current = window.setTimeout(() => {
      const below = rect.top < 34;
      setTip({
        name,
        file,
        below,
        top: below ? rect.bottom + 6 : rect.top - 30,
        left: Math.max(8, rect.left),
      });
    }, 400);
  };

  const hideTip = () => {
    if (tipTimer.current !== null) {
      window.clearTimeout(tipTimer.current);
      tipTimer.current = null;
    }
    setTip(null);
  };

  const renderMessage = (message: string): ReactNode => {
    const parts = message.split(/(`[^`]+`)/);
    let offset = 0;
    return parts.map((part) => {
      const start = offset;
      offset += part.length;
      if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
        const name = part.slice(1, -1);
        const file = isFile(name);
        return (
          <span
            key={`${start}-${part.length}`}
            className="ui-cmtc__ref"
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse") showTip(event, name, file);
            }}
            onPointerLeave={hideTip}
          >
            <RefIcon file={file} />
            <span className="ui-cmtc__ref-name">{name}</span>
          </span>
        );
      }
      return <Fragment key={`${start}-${part.length}`}>{part}</Fragment>;
    });
  };

  const renderInfo = (commit: TrackCommit) => {
    const time = timeLabel(commit);
    const files =
      typeof commit.files === "number" && Number.isFinite(commit.files) && commit.files >= 0
        ? Math.round(commit.files)
        : null;
    const added =
      typeof commit.added === "number" && Number.isFinite(commit.added) && commit.added >= 0
        ? Math.round(commit.added)
        : null;
    const removed =
      typeof commit.removed === "number" && Number.isFinite(commit.removed) && commit.removed >= 0
        ? Math.round(commit.removed)
        : null;
    const body = typeof commit.body === "string" ? commit.body.trim() : "";
    const isCopied = copied === commit.id;
    return (
      <div className="ui-cmtc__info">
        <p className="ui-cmtc__line">
          <span className="ui-cmtc__by" dir="auto">
            {personOf(commit.author)}
            {commit.coAuthor ? (
              <>
                <span className="ui-cmtc__with">{words.with}</span>
                {personOf(commit.coAuthor)}
              </>
            ) : null}
          </span>
          <span className="ui-cmtc__sep" aria-hidden="true">
            ·
          </span>
          {time.full ? (
            <span className="ui-cmtc__date" dir="auto">
              {time.full}
            </span>
          ) : null}
        </p>
        <p className="ui-cmtc__line">
          <code className="ui-cmtc__hash" title={commit.id}>
            {commit.id.slice(0, 7)}
          </code>
          <Button
            unstyled
            type="button"
            className="ui-cmtc__copy"
            aria-label={isCopied ? words.copied : words.copy}
            title={isCopied ? words.copied : words.copy}
            data-done={isCopied ? "" : undefined}
            onClick={() => void copyHash(commit.id)}
          >
            <CopyIcon />
          </Button>
          {files === null ? null : (
            <>
              <span className="ui-cmtc__sep" aria-hidden="true">
                ·
              </span>
              <span>{words.files(files)}</span>
            </>
          )}
          {added === null && removed === null ? null : (
            <span className="ui-cmtc__diff" dir="ltr">
              {added === null ? null : <span className="ui-cmtc__add">+{added}</span>}
              {removed === null ? null : <span className="ui-cmtc__del">−{removed}</span>}
            </span>
          )}
        </p>
        {body ? (
          <p className="ui-cmtc__body" dir="auto">
            {body}
          </p>
        ) : null}
      </div>
    );
  };

  const renderSub = (sub: TrackCommit, parentIndex: number, subIndex: number) => {
    const detailsId = `${uid}-${parentIndex}-${subIndex}`;
    const isOpen = openId === sub.id;
    const time = timeLabel(sub);
    const kind = kindOf(sub.kind);
    const message = plain(sub.message);
    return (
      <li className="ui-cmtc__sub" key={sub.id} data-open={isOpen ? "" : undefined}>
        <Button
          unstyled
          type="button"
          className="ui-cmtc__subrow"
          data-cmtc-row=""
          title={authorLabel(sub)}
          aria-expanded={isOpen}
          aria-controls={detailsId}
          onClick={() => toggle(sub)}
        >
          <span className="ui-cmtc__dot" aria-hidden="true" />
          <span
            className="ui-cmtc__submsg"
            title={message || undefined}
            data-untitled={message ? undefined : ""}
          >
            <bdi>{message ? renderMessage(sub.message) : words.untitled}</bdi>
          </span>
          <span className="ui-cmtc__sr">– {authorLabel(sub)}</span>
          {kind ? (
            <span
              className="ui-cmtc__kind"
              title={kind.label}
              style={withVars({ "--ui-cmtc-k": kind.css })}
            >
              <bdi>{kind.label}</bdi>
            </span>
          ) : null}
          <span className="ui-cmtc__detail">
            <bdi>{time.rel}</bdi>
          </span>
        </Button>
        <div
          className="ui-cmtc__details"
          id={detailsId}
          data-nested="true"
          data-open={isOpen ? "" : undefined}
          inert={!isOpen || undefined}
        >
          <div className="ui-cmtc__details-in">{renderInfo(sub)}</div>
        </div>
      </li>
    );
  };

  const renderRow = (commit: TrackCommit, index: number) => {
    const kind = kindOf(commit.kind);
    const time = timeLabel(commit);
    const isOpen = openId === commit.id;
    const branchCommits = commit.commits ?? [];
    const hasBranch = branchCommits.length > 0;
    const branchOpen = openBranches.includes(commit.id);
    const detailsId = `${uid}-${index}`;
    const message = plain(commit.message);
    const previous = index > 0 ? items[index - 1] : undefined;
    const next = items[index + 1];
    const pendingAt = items.findIndex((item) => item.pending);
    const sparkRows = pendingAt >= 0 ? rowsAfter(items, pendingAt, openBranches, openId) : 0;
    const inSpark = (at: number) => pendingAt >= 0 && at >= pendingAt && at < pendingAt + sparkRows;
    const attrs = {
      "data-in": previous
        ? previous.pending || commit.pending || inSpark(index - 1)
          ? "off"
          : "on"
        : undefined,
      "data-out":
        !next && !hasMore
          ? undefined
          : commit.pending || next?.pending || inSpark(index)
            ? "off"
            : "on",
    };
    const entering = entered.includes(commit.id);

    if (commit.pending) {
      return (
        <li
          className="ui-cmtc__item"
          key={commit.id}
          {...attrs}
          data-pending=""
          data-enter={entering ? "" : undefined}
          style={withVars({ "--ui-cmtc-i": Math.min(index, 12) })}
        >
          <Spark rows={sparkRows} row={touch ? 40 : 32} />
          <div
            className="ui-cmtc__row"
            role="group"
            aria-label={`${commit.author.name || "—"}: ${words.committing} – ${message}`}
            title={authorLabel(commit)}
          >
            <span className="ui-cmtc__marker" data-kind="running" aria-hidden="true">
              <RunningIcon />
            </span>
            <span
              className="ui-cmtc__msg"
              title={message || words.untitled}
              data-untitled={message ? undefined : ""}
            >
              <bdi>{message ? renderMessage(commit.message) : words.committing}</bdi>
            </span>
            <span className="ui-cmtc__sr">{` – ${authorLabel(commit)}`}</span>
            <span className="ui-cmtc__time">
              <span className="ui-cmtc__status">{words.committing}</span>
            </span>
          </div>
        </li>
      );
    }

    return (
      <li
        className="ui-cmtc__item"
        key={commit.id}
        {...attrs}
        data-open={isOpen ? "" : undefined}
        data-expanded={hasBranch && branchOpen ? "true" : undefined}
        data-enter={entering ? "" : undefined}
        style={withVars({ "--ui-cmtc-i": Math.min(index, 12) })}
      >
        <Button
          unstyled
          type="button"
          className="ui-cmtc__row"
          data-cmtc-row=""
          title={authorLabel(commit)}
          aria-expanded={hasBranch ? branchOpen : isOpen}
          aria-controls={detailsId}
          onClick={() => toggle(commit)}
        >
          <span className="ui-cmtc__marker" data-kind="done" aria-hidden="true">
            <CheckIcon />
          </span>
          <span
            className="ui-cmtc__msg"
            title={message || undefined}
            data-untitled={message ? undefined : ""}
          >
            <bdi>{message ? renderMessage(commit.message) : words.untitled}</bdi>
          </span>
          <span className="ui-cmtc__sr">– {authorLabel(commit)}</span>
          {commit.tag ? (
            <span className="ui-cmtc__tag" title={commit.tag}>
              {commit.tag}
            </span>
          ) : null}
          {hasBranch ? (
            <>
              <span className="ui-cmtc__fold" aria-hidden="true">
                <CaretIcon />
              </span>
              <span className="ui-cmtc__sr">, {words.commits(branchCommits.length)}</span>
            </>
          ) : null}
          {kind ? (
            <span
              className="ui-cmtc__kind"
              title={kind.label}
              style={withVars({ "--ui-cmtc-k": kind.css })}
            >
              <bdi>{kind.label}</bdi>
            </span>
          ) : null}
          <span className="ui-cmtc__time">
            <bdi>{time.rel}</bdi>
          </span>
        </Button>
        {hasBranch ? (
          <>
            <span className="ui-cmtc__wire" aria-hidden="true">
              <svg className="ui-cmtc__bend" viewBox="0 0 28 14" width="28" height="14">
                <path d="M9 0 C9 8 21 6 21 14" />
              </svg>
              <span className="ui-cmtc__spine" />
              <svg
                className="ui-cmtc__bend ui-cmtc__bend--in"
                viewBox="0 0 28 14"
                width="28"
                height="14"
              >
                <path d="M21 0 C21 8 9 6 9 14" />
              </svg>
            </span>
            <div
              className="ui-cmtc__subs"
              id={detailsId}
              data-open={branchOpen ? "true" : undefined}
              inert={!branchOpen || undefined}
            >
              <ul
                className="ui-cmtc__sublist"
                aria-label={message || words.commits(branchCommits.length)}
              >
                {branchCommits.map((sub, subIndex) => renderSub(sub, index, subIndex))}
              </ul>
            </div>
          </>
        ) : (
          <div
            className="ui-cmtc__details"
            id={detailsId}
            data-open={isOpen ? "" : undefined}
            inert={!isOpen || undefined}
          >
            <div className="ui-cmtc__details-in">{renderInfo(commit)}</div>
          </div>
        )}
      </li>
    );
  };

  const onListKeyDown = (event: KeyboardEvent<HTMLOListElement>) => {
    const rows = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>("[data-cmtc-row]"),
    ).filter((row) => !row.closest("[inert]"));
    if (rows.length === 0) return;
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const index = active ? rows.indexOf(active) : -1;

    if (event.key === "Escape") {
      if (openId !== null) {
        event.preventDefault();
        setOpen(null);
        return;
      }
      const item = active?.closest<HTMLElement>(".ui-cmtc__item");
      if (item && item.hasAttribute("data-expanded")) {
        const roster = Array.from(
          event.currentTarget.querySelectorAll<HTMLElement>(".ui-cmtc__item"),
        );
        const position = roster.indexOf(item);
        const commit = position >= 0 ? items[position] : undefined;
        if (commit) {
          event.preventDefault();
          toggleBranch(commit);
        }
      }
      return;
    }

    const go = (next: number) => {
      event.preventDefault();
      rows[Math.max(0, Math.min(rows.length - 1, next))]?.focus();
    };
    if (event.key === "ArrowDown") go(index + 1);
    else if (event.key === "ArrowUp") go(index <= 0 ? 0 : index - 1);
    else if (event.key === "Home") go(0);
    else if (event.key === "End") go(rows.length - 1);
  };

  return (
    <div
      className={cn("ui-cmtc", className)}
      data-open={openId !== null ? "" : undefined}
      style={maxHeight === undefined ? undefined : withVars({ "--ui-cmtc-max": `${maxHeight}px` })}
    >
      <div className="ui-cmtc__head">
        <span className="ui-cmtc__switch">
          {branches.length > 1 ? (
            <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
              <DropdownMenuTrigger unstyled asChild>
                <Button
                  unstyled
                  ref={branchButton}
                  type="button"
                  className="ui-cmtc__branch"
                  aria-label={`${words.switchBranch}: ${currentBranch}`}
                >
                  <span className="ui-cmtc__branch-name" dir="auto">
                    {currentBranch}
                  </span>
                  <span className="ui-cmtc__chev">
                    <CaretIcon />
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                unstyled
                className="ui-cmtc__menu"
                aria-label={words.switchBranch}
                render={<div />}
              >
                <DropdownMenuRadioGroup
                  value={currentBranch}
                  onValueChange={(name) => setBranch(name)}
                >
                  {branches.map((name) => {
                    const current = name === currentBranch;
                    return (
                      <DropdownMenuRadioItem
                        key={name}
                        unstyled
                        closeOnSelect
                        value={name}
                        className="ui-cmtc__option"
                        render={<Button unstyled type="button" />}
                      >
                        <span className="ui-cmtc__option-name" dir="auto" title={name}>
                          {name}
                        </span>
                        {current ? (
                          <span className="ui-cmtc__option-tick">
                            <TickIcon />
                          </span>
                        ) : null}
                      </DropdownMenuRadioItem>
                    );
                  })}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <span className="ui-cmtc__branch" data-static="">
              <span className="ui-cmtc__branch-name" dir="auto">
                {currentBranch || words.title}
              </span>
            </span>
          )}
        </span>
        <span className="ui-cmtc__count" dir="auto">
          {words.commits(total)}
        </span>
      </div>

      {items.length === 0 ? <p className="ui-cmtc__empty">{words.empty}</p> : null}
      <div className="ui-cmtc__scroll" hidden={items.length === 0}>
        <ol
          className="ui-cmtc__list"
          aria-label={currentBranch ? `${words.title} – ${currentBranch}` : words.title}
          data-more={hasMore ? "true" : undefined}
          onKeyDown={onListKeyDown}
        >
          {items.map((commit, index) => renderRow(commit, index))}
        </ol>
      </div>

      {tip ? (
        <div
          ref={tipRef}
          className="ui-cmtc__card-tip"
          role="tooltip"
          popover="manual"
          data-below={tip.below ? "" : undefined}
          style={{ top: tip.top, left: tip.left }}
        >
          <span className="ui-cmtc__tip-icon">
            <RefIcon file={tip.file} />
          </span>
          <span className="ui-cmtc__tip-name">{tip.name}</span>
          <span className="ui-cmtc__tip-detail">
            {refs?.[tip.name] ?? (tip.file ? words.file : words.branch)}
          </span>
        </div>
      ) : null}

      <span className="ui-cmtc__sr" role="status" aria-live="polite">
        {landed}
      </span>
    </div>
  );
}
