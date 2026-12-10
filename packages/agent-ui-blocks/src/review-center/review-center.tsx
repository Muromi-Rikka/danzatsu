"use client";

import {
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type Ref,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount } from "@danzatsu/agent-ui-core/lib/format";
import { useNow } from "../lib/now";
import { useChange } from "../lib/use-change";
import { withVars } from "../lib/css";
import {
  CheckIcon,
  ChevronIcon,
  CrossIcon,
  EditIcon,
  MarkIcon,
  NoteIcon,
  SourceIcon,
} from "./review-center-icons";
import "@danzatsu/agent-ui-core/css/review-center/review-center.css";
import { Button } from "@danzatsu/agent-ui/button";
import { Input } from "@danzatsu/agent-ui/input";
import { Textarea } from "@danzatsu/agent-ui/textarea";

export type ReviewRisk = "high" | "medium" | "low";
export type ReviewFilter = "all" | "high" | "unsure";
export type ReviewOrder = "risk" | "oldest" | "given";

export interface ReviewSpan {
  text: string;
  note?: string;
  source?: string;
}

export type ReviewText = string | Array<string | ReviewSpan>;

export interface ReviewField {
  label: string;
  value: ReviewText;
}

export interface ReviewFile {
  path: string;
  added?: number;
  removed?: number;
  diff?: string;
  start?: number;
  /** Spans of `diff` the agent is unsure about; each `text` must occur in the diff. */
  flags?: ReviewSpan[];
}

export interface ReviewStep {
  title: string;
  tool?: string;
  icon?: ReactNode;
  detail?: string;
  flag?: boolean;
}

export interface ReviewItem {
  id: string;
  title: string;
  agent: string;
  model?: string;
  icon?: ReactNode;
  type: string;
  risk: ReviewRisk;
  confidence: number;
  createdAt: number;
  reasoning?: string;
  fields?: ReviewField[];
  body?: ReviewText;
  bodyLabel?: string;
  format?: "text" | "code";
  sources?: string[];
  files?: ReviewFile[];
  steps?: ReviewStep[];
}

export interface ReviewResult {
  decision: "approved" | "rejected";
  reason?: string;
  text?: string;
  fields?: ReviewField[];
}

export interface ReviewCenterHandle {
  approve: () => void;
  reject: (reason?: string) => void;
  edit: () => void;
  setDraft: (text: string) => void;
  save: () => void;
  cancel: () => void;
  skip: () => void;
  next: () => void;
  previous: () => void;
  undo: () => void;
  peek: (index: number | null) => void;
  select: (id: string) => void;
}

export interface ReviewCenterProps {
  items: ReviewItem[];
  onDecide?: (item: ReviewItem, result: ReviewResult) => void;
  onUndo?: (item: ReviewItem, result: ReviewResult) => void;
  onSkip?: (item: ReviewItem) => void;
  reviewed?: number;
  total?: number;
  sla?: number;
  now?: number;
  lowConfidence?: number;
  reasons?: string[];
  order?: ReviewOrder;
  filter?: ReviewFilter;
  defaultFilter?: ReviewFilter;
  onFilterChange?: (filter: ReviewFilter) => void;
  ref?: Ref<ReviewCenterHandle>;
  title?: string;
  className?: string;
}

const DEFAULT_REASONS = ["Wrong info", "Tone", "Not allowed", "Other"];
const RISK_WEIGHT: Record<ReviewRisk, number> = { high: 0, medium: 1, low: 2 };
const RISK_WORDS: Record<ReviewRisk, string> = {
  high: "High risk",
  medium: "Medium risk",
  low: "Low risk",
};
const FILTERS: Array<{ id: ReviewFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "high", label: "High risk" },
  { id: "unsure", label: "Unsure" },
];
const ROW_STAGGER = 50;
const ROW_BASE_DELAY = 80;
const ROW_MAX_DELAY = 420;
const LEAVE_MS = 460;
const GHOST_MS = 520;
const CHIP_MS = 6200;
const PRESS_MS = 360;

type EnterKind = "first" | "new" | "in" | "decide" | "down" | "up" | "fade";
type DiffKind = "ctx" | "add" | "del";

interface DiffLine {
  kind: DiffKind | "hunk";
  number?: number;
  text: string;
}

interface Tip {
  key: string;
  note: string;
  source?: string;
  left: number;
  top?: number;
  bottom?: number;
  x: number;
  side: "above" | "below";
}

interface DecisionRecord {
  item: ReviewItem;
  result: ReviewResult;
}

const NO_FIELDS: ReviewField[] = [];
const NO_FILES: ReviewFile[] = [];
const NO_SOURCES: string[] = [];
const NO_STEPS: ReviewStep[] = [];

function textOf(value: ReviewText | undefined): string {
  if (value === undefined) return "";
  if (typeof value === "string") return value;
  return value.map((part) => (typeof part === "string" ? part : part.text)).join("");
}

function isFlag(part: string | ReviewSpan): part is ReviewSpan {
  return typeof part !== "string";
}

function waitWords(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

function rowDelay(index: number): string {
  return `${Math.min(ROW_BASE_DELAY + index * ROW_STAGGER, ROW_MAX_DELAY)}ms`;
}

function initials(name: string): string {
  return name
    .split(/[\s_-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join("");
}

function rowLabel(item: ReviewItem, waiting: string): string {
  const base = `${item.title}. ${item.type}, ${item.risk} risk, ${Math.round(item.confidence * 100)}% confidence`;
  return waiting ? `${base}, waiting ${waiting}` : base;
}

function flagLabel(span: ReviewSpan): string {
  return `${span.text} – ${span.note ?? "the agent is unsure"}`;
}

function omit<T>(record: Record<string, T>, key: string): Record<string, T> {
  if (!(key in record)) return record;
  const next = { ...record };
  delete next[key];
  return next;
}

function parseDiff(file: ReviewFile): DiffLine[] {
  if (!file.diff) return [];
  const raw = file.diff.replace(/\r\n/g, "\n").split("\n");
  if (raw.length > 0 && raw[raw.length - 1] === "") raw.pop();
  let from = file.start ?? 1;
  let to = file.start ?? 1;
  return raw.map((line) => {
    if (line.startsWith("@@")) return { kind: "hunk", text: line };
    if (line.startsWith("+")) {
      const parsed: DiffLine = { kind: "add", number: to, text: line.slice(1) };
      to += 1;
      return parsed;
    }
    if (line.startsWith("-")) {
      const parsed: DiffLine = { kind: "del", number: from, text: line.slice(1) };
      from += 1;
      return parsed;
    }
    const parsed: DiffLine = {
      kind: "ctx",
      number: from,
      text: line.startsWith(" ") ? line.slice(1) : line,
    };
    from += 1;
    to += 1;
    return parsed;
  });
}

const WORD_KINDS: Record<string, "kw" | "type"> = {
  as: "kw",
  async: "kw",
  await: "kw",
  break: "kw",
  case: "kw",
  catch: "kw",
  class: "kw",
  const: "kw",
  continue: "kw",
  default: "kw",
  delete: "kw",
  do: "kw",
  else: "kw",
  export: "kw",
  extends: "kw",
  finally: "kw",
  for: "kw",
  from: "kw",
  function: "kw",
  if: "kw",
  import: "kw",
  in: "kw",
  interface: "kw",
  let: "kw",
  new: "kw",
  null: "kw",
  of: "kw",
  return: "kw",
  switch: "kw",
  throw: "kw",
  try: "kw",
  type: "kw",
  typeof: "kw",
  undefined: "kw",
  var: "kw",
  while: "kw",
  yield: "kw",
  true: "kw",
  false: "kw",
  Array: "type",
  Error: "type",
  Map: "type",
  Promise: "type",
  Record: "type",
  Request: "type",
  Response: "type",
  Set: "type",
  boolean: "type",
  number: "type",
  string: "type",
  unknown: "type",
  void: "type",
};

const TOKEN_PATTERN =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)|([A-Za-z_$][\w$]*)|(\s+)|([^\sA-Za-z_$]+)/g;

type TokenKind = "kw" | "str" | "fn" | "type" | "com";

/** A compact syntax highlighter: keywords, strings, comments, application types and calls. */
function tokenize(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let index = 0;
  for (const match of text.matchAll(TOKEN_PATTERN)) {
    if (match.index > index) nodes.push(text.slice(index, match.index));
    index = match.index + match[0].length;
    const [raw, comment, string, word] = match;
    let kind: TokenKind | undefined;
    if (comment) kind = "com";
    else if (string) kind = "str";
    else if (word) {
      const after = text.slice(index);
      const nextChar = after.trimStart()[0];
      const known = WORD_KINDS[word];
      if (known) kind = known;
      else if (/^[A-Z][A-Z0-9_]+$/.test(word)) kind = "kw";
      else if (nextChar === "(") kind = "fn";
    }
    nodes.push(
      kind ? (
        <span key={`${index}-${raw}`} data-tok={kind}>
          {raw}
        </span>
      ) : (
        raw
      ),
    );
  }
  if (index < text.length) nodes.push(text.slice(index));
  return nodes;
}

interface DiffFilesProps {
  files: ReviewFile[];
  itemId: string;
  tipKey: string | null;
  onOpen: (key: string, span: ReviewSpan, node: HTMLElement) => void;
  onClose: () => void;
  register: (key: string, node: HTMLElement | null) => void;
  describedBy?: string;
}

function DiffFiles({
  files,
  itemId,
  tipKey,
  onOpen,
  onClose,
  register,
  describedBy,
}: DiffFilesProps) {
  return (
    <div className="ui-rvcc__code">
      {files.map((file, fileIndex) => {
        const lines = parseDiff(file);
        const added = file.added ?? lines.filter((line) => line.kind === "add").length;
        const removed = file.removed ?? lines.filter((line) => line.kind === "del").length;
        const slash = file.path.lastIndexOf("/");
        const dir = slash === -1 ? "" : file.path.slice(0, slash + 1);
        const name = slash === -1 ? file.path : file.path.slice(slash + 1);
        const flags = file.flags ?? [];
        return (
          <div className="ui-rvcc__file" key={`${itemId}-${file.path}`}>
            <div className="ui-rvcc__file-head">
              <span className="ui-rvcc__path" title={file.path}>
                {dir ? <span className="ui-rvcc__dir">{dir}</span> : null}
                {name}
              </span>
              <span className="ui-rvcc__count-add">+{added}</span>
              <span className="ui-rvcc__count-del">−{removed}</span>
            </div>
            {lines.length > 0 ? (
              <div className="ui-rvcc__diff">
                {lines.map((line, lineIndex) => {
                  if (line.kind === "hunk") {
                    return (
                      <span className="ui-rvcc__hunk" key={`${file.path}-hunk-${line.text}`}>
                        {line.text}
                      </span>
                    );
                  }
                  const key = `${itemId}-${fileIndex}-${lineIndex}`;
                  return (
                    <span
                      className="ui-rvcc__line"
                      data-diff={line.kind}
                      key={`${file.path}-${String(line.number ?? 0)}-${line.kind}`}
                    >
                      <span className="ui-rvcc__ln">
                        {line.kind === "del" ? <span className="ui-rvcc__sign">−</span> : null}
                        {line.kind === "add" ? <span className="ui-rvcc__sign">+</span> : null}
                        {line.number}
                      </span>
                      <span className="ui-rvcc__src">
                        {renderLine(
                          line.text,
                          flags,
                          key,
                          tipKey,
                          onOpen,
                          onClose,
                          register,
                          describedBy,
                        )}
                      </span>
                    </span>
                  );
                })}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function lineFlagHits(
  text: string,
  flags: ReviewSpan[],
): Array<{ span: ReviewSpan; at: number; index: number }> {
  const found: Array<{ span: ReviewSpan; at: number }> = [];
  for (const span of flags) {
    if (!span.text) continue;
    const at = text.indexOf(span.text);
    if (at !== -1) found.push({ span, at });
  }
  found.sort((left, right) => left.at - right.at);
  const retained: Array<{ span: ReviewSpan; at: number; index: number }> = [];
  let cursor = 0;
  for (const hit of found) {
    if (hit.at < cursor) continue;
    retained.push({ ...hit, index: retained.length });
    cursor = hit.at + hit.span.text.length;
  }
  return retained;
}

function fileFlagStops(item: ReviewItem): Array<{ key: string; span: ReviewSpan }> {
  const stops: Array<{ key: string; span: ReviewSpan }> = [];
  (item.files ?? NO_FILES).forEach((file, fileIndex) => {
    const flags = file.flags ?? [];
    if (flags.length === 0) return;
    parseDiff(file).forEach((line, lineIndex) => {
      if (line.kind === "hunk") return;
      for (const hit of lineFlagHits(line.text, flags)) {
        stops.push({ key: `${item.id}-${fileIndex}-${lineIndex}-${hit.index}`, span: hit.span });
      }
    });
  });
  return stops;
}

function renderLine(
  text: string,
  flags: ReviewSpan[],
  keyBase: string,
  tipKey: string | null,
  onOpen: (key: string, span: ReviewSpan, node: HTMLElement) => void,
  onClose: () => void,
  register: (key: string, node: HTMLElement | null) => void,
  describedBy?: string,
): ReactNode[] {
  const hits = lineFlagHits(text, flags);
  if (hits.length === 0) return [<span key="plain">{tokenize(text)}</span>];
  const nodes: ReactNode[] = [];
  let cursor = 0;
  hits.forEach((hit) => {
    if (hit.at > cursor) {
      nodes.push(<span key={`pre-${hit.index}`}>{tokenize(text.slice(cursor, hit.at))}</span>);
    }
    const key = `${keyBase}-${hit.index}`;
    const active = tipKey === key;
    nodes.push(
      <mark
        key={key}
        className="ui-rvcc__flag"
        tabIndex={0}
        data-on={active ? "" : undefined}
        aria-label={flagLabel(hit.span)}
        aria-describedby={active ? describedBy : undefined}
        ref={(node) => register(key, node)}
        onFocus={(event) => onOpen(key, hit.span, event.currentTarget)}
        onBlur={onClose}
        onMouseEnter={(event) => onOpen(key, hit.span, event.currentTarget)}
        onMouseLeave={onClose}
      >
        {hit.span.text}
      </mark>,
    );
    cursor = hit.at + hit.span.text.length;
  });
  if (cursor < text.length) nodes.push(<span key="post">{tokenize(text.slice(cursor))}</span>);
  return nodes;
}

function insertion(original: string, draft: string): { head: string; ins: string; tail: string } {
  let start = 0;
  while (start < original.length && start < draft.length && original[start] === draft[start])
    start += 1;
  let end = 0;
  while (
    end < original.length - start &&
    end < draft.length - start &&
    original[original.length - 1 - end] === draft[draft.length - 1 - end]
  ) {
    end += 1;
  }
  return {
    head: draft.slice(0, start),
    ins: draft.slice(start, draft.length - end),
    tail: draft.slice(draft.length - end),
  };
}

export function ReviewCenter({
  items,
  onDecide,
  onUndo,
  onSkip,
  reviewed = 0,
  total,
  sla = 1_800_000,
  now,
  lowConfidence = 0.7,
  reasons = DEFAULT_REASONS,
  order = "risk",
  filter,
  defaultFilter = "all",
  onFilterChange,
  ref,
  title = "Review center",
  className,
}: ReviewCenterProps) {
  const uid = useId();
  const clock = useNow(true, now);
  const [value, setValue] = useChange(filter, defaultFilter, onFilterChange);
  const [decided, setDecided] = useState<Record<string, ReviewResult>>({});
  const [skipped, setSkipped] = useState<Record<string, true>>({});
  const [leaving, setLeaving] = useState<Record<string, true>>({});
  const [current, setCurrent] = useState<string | null>(items[0]?.id ?? null);
  const [mode, setMode] = useState<"view" | "edit" | "reason">("view");
  const [draft, setDraft] = useState("");
  const [draftFields, setDraftFields] = useState<Record<string, string>>({});
  const [last, setLast] = useState<DecisionRecord | null>(null);
  const [chip, setChip] = useState<DecisionRecord | null>(null);
  const [ghost, setGhost] = useState<DecisionRecord | null>(null);
  const [enter, setEnter] = useState<{ kind: EnterKind; delay: string }>({
    kind: "first",
    delay: "0ms",
  });
  const [tip, setTip] = useState<Tip | null>(null);
  const [pressed, setPressed] = useState<string | null>(null);
  const [spoken, setSpoken] = useState("");
  const [arrivals, setArrivals] = useState<Record<string, { kind: EnterKind; delay: string }>>({});

  const rootRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const detailRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<HTMLTextAreaElement | null>(null);
  const flagNodes = useRef(new Map<string, HTMLElement>());
  const present = useRef(new Set(items.map((item) => item.id)));
  const everSeen = useRef(new Set(items.map((item) => item.id)));
  const timers = useRef<number[]>([]);

  const later = useCallback((fn: () => void, ms: number) => {
    // react-doctor-disable-next-line effect-needs-cleanup -- every handle is tracked and cleared on unmount.
    const id = window.setTimeout(fn, ms);
    timers.current.push(id);
  }, []);

  useEffect(
    () => () => {
      for (const id of timers.current) window.clearTimeout(id);
      timers.current = [];
    },
    [],
  );

  useEffect(() => {
    const known = present.current;
    const fresh = items.filter((item) => !known.has(item.id));
    if (fresh.length === 0) return;
    present.current = new Set(items.map((item) => item.id));
    const returning = new Set(
      fresh.filter((item) => everSeen.current.has(item.id)).map((item) => item.id),
    );
    for (const item of items) everSeen.current.add(item.id);
    setArrivals((previous) => {
      const next = { ...previous };
      fresh.forEach((item, index) => {
        next[item.id] = {
          kind: returning.has(item.id) ? "in" : "new",
          delay: `${index * 60}ms`,
        };
      });
      return next;
    });
    later(() => {
      setArrivals((previous) => {
        const next = { ...previous };
        for (const item of fresh) delete next[item.id];
        return next;
      });
    }, 2600);
  }, [items, later]);

  const open = useMemo(() => items.filter((item) => !decided[item.id]), [items, decided]);
  const pending = useMemo(
    () => items.filter((item) => !decided[item.id] || leaving[item.id]),
    [items, decided, leaving],
  );

  const matches = useCallback(
    (item: ReviewItem) => {
      if (value === "high") return item.risk === "high";
      if (value === "unsure") return item.confidence < lowConfidence;
      return true;
    },
    [value, lowConfidence],
  );

  const sortItems = useCallback(
    (list: ReviewItem[]) => {
      if (order === "given") return list;
      return [...list].toSorted((left, right) => {
        if (order === "oldest") return left.createdAt - right.createdAt;
        const risk = RISK_WEIGHT[left.risk] - RISK_WEIGHT[right.risk];
        return risk === 0 ? left.createdAt - right.createdAt : risk;
      });
    },
    [order],
  );

  const visible = useMemo(() => sortItems(open.filter(matches)), [open, matches, sortItems]);
  const rows = useMemo(() => sortItems(pending.filter(matches)), [pending, matches, sortItems]);

  const active = useMemo(
    () => visible.find((item) => item.id === current) ?? visible[0] ?? null,
    [visible, current],
  );

  const decidedCount = Object.keys(decided).length;
  const totalCount = total ?? reviewed + items.length;
  const done = reviewed + decidedCount;
  const percent = totalCount > 0 ? Math.min(100, (done / totalCount) * 100) : 0;

  const oldest = useMemo(() => {
    let oldestItem: ReviewItem | null = null;
    for (const item of open) {
      if (!oldestItem || item.createdAt < oldestItem.createdAt) oldestItem = item;
    }
    return oldestItem;
  }, [open]);
  const oldestAge = oldest ? Math.max(0, clock - oldest.createdAt) : 0;
  const slaState = oldestAge >= sla ? "over" : oldestAge >= sla * 0.75 ? "near" : undefined;

  const counts = useMemo(
    () => ({
      all: open.length,
      high: open.filter((item) => item.risk === "high").length,
      unsure: open.filter((item) => item.confidence < lowConfidence).length,
    }),
    [open, lowConfidence],
  );

  const tipId = `${uid}-tip`;
  const describedBy = tip ? tipId : undefined;

  const register = useCallback((key: string, node: HTMLElement | null) => {
    if (node) flagNodes.current.set(key, node);
    else flagNodes.current.delete(key);
  }, []);

  const openTip = useCallback((key: string, span: ReviewSpan, node: HTMLElement) => {
    const detail = detailRef.current;
    if (!detail) return;
    const box = detail.getBoundingClientRect();
    const rect = node.getBoundingClientRect();
    const above = rect.top - box.top > 72;
    const width = 300;
    const left = Math.min(
      Math.max(rect.left - box.left - 8, 8),
      Math.max(8, detail.clientWidth - width - 8),
    );
    const x = Math.min(Math.max(rect.left - box.left + rect.width / 2 - left, 18), width - 18);
    setTip({
      key,
      note: span.note ?? "The agent is unsure about this part.",
      source: span.source,
      left,
      x,
      side: above ? "above" : "below",
      top: above ? undefined : rect.bottom - box.top + 6,
      bottom: above ? box.bottom - rect.top + 6 : undefined,
    });
  }, []);

  const closeTip = useCallback(() => setTip(null), []);

  const press = useCallback(
    (key: string) => {
      setPressed(key);
      later(() => setPressed((held) => (held === key ? null : held)), PRESS_MS);
    },
    [later],
  );

  const resetDraft = useCallback((item: ReviewItem) => {
    setDraft(textOf(item.body));
    setDraftFields(
      Object.fromEntries(
        (item.fields ?? NO_FIELDS).map((field) => [field.label, textOf(field.value)]),
      ),
    );
  }, []);

  const focusRoot = useCallback(() => rootRef.current?.focus(), []);

  const select = useCallback((id: string, kind: EnterKind = "fade") => {
    setCurrent(id);
    setEnter({ kind, delay: "0ms" });
    setMode("view");
    setTip(null);
  }, []);

  const move = useCallback(
    (step: number) => {
      if (visible.length === 0) return;
      const index = visible.findIndex((item) => item.id === active?.id);
      const nextIndex = Math.min(visible.length - 1, Math.max(0, (index < 0 ? 0 : index) + step));
      const next = visible[nextIndex];
      if (!next) return;
      select(next.id, step > 0 ? "down" : "up");
    },
    [visible, active, select],
  );

  const finish = useCallback(
    (item: ReviewItem, result: ReviewResult, verb: string) => {
      const left = Math.max(0, open.length - 1);
      setDecided((previous) => ({ ...previous, [item.id]: result }));
      setSkipped((previous) => omit(previous, item.id));
      setLeaving((previous) => ({ ...previous, [item.id]: true }));
      setLast({ item, result });
      setChip({ item, result });
      setGhost({ item, result });
      setMode("view");
      setTip(null);
      setDraft("");
      setDraftFields({});
      setEnter({ kind: "decide", delay: "0ms" });
      setSpoken(`${verb} ${item.title}. ${formatCount(left)} left.`);
      const next = visible.find((entry) => entry.id !== item.id);
      if (next) setCurrent(next.id);
      else setCurrent(null);
      later(() => setLeaving((previous) => omit(previous, item.id)), LEAVE_MS);
      later(
        () =>
          setGhost((previous) =>
            previous && previous.item.id === item.id && previous.result === result
              ? null
              : previous,
          ),
        GHOST_MS,
      );
      later(
        () =>
          setChip((previous) =>
            previous && previous.item.id === item.id && previous.result === result
              ? null
              : previous,
          ),
        CHIP_MS,
      );
      onDecide?.(item, result);
    },
    [open.length, visible, later, onDecide],
  );

  const approve = useCallback(() => {
    if (!active) return;
    press("approve");
    if (mode === "edit") {
      const text = draft.trim();
      const edited = text.length > 0 && text !== textOf(active.body).trim();
      finish(
        active,
        edited ? { decision: "approved", text, fields: active.fields } : { decision: "approved" },
        edited ? "Edited and approved" : "Approved",
      );
      return;
    }
    finish(active, { decision: "approved" }, "Approved");
  }, [active, mode, draft, press, finish]);

  const reject = useCallback(
    (reason?: string) => {
      if (!active) return;
      press("reject");
      if (!reason) {
        setMode((held) => (held === "reason" ? "view" : "reason"));
        return;
      }
      finish(active, { decision: "rejected", reason }, "Rejected");
    },
    [active, press, finish],
  );

  const startEdit = useCallback(() => {
    if (!active) return;
    if (!active.body && !(active.fields?.length ?? 0)) return;
    resetDraft(active);
    setMode("edit");
    setEnter({ kind: "fade", delay: "0ms" });
    setTip(null);
  }, [active, resetDraft]);

  const save = useCallback(() => {
    if (!active) return;
    if (mode !== "edit") return;
    const original = textOf(active.body);
    const changedFields = (active.fields ?? NO_FIELDS)
      .filter((field) => draftFields[field.label] !== textOf(field.value))
      .map((field) => ({ label: field.label, value: draftFields[field.label] ?? "" }));
    const text = draft !== original ? draft : undefined;
    finish(
      active,
      {
        decision: "approved",
        text,
        fields: changedFields.length > 0 ? changedFields : undefined,
      },
      text !== undefined || changedFields.length > 0 ? "Edited and approved" : "Approved",
    );
  }, [active, mode, draft, draftFields, finish]);

  const cancel = useCallback(() => {
    setMode("view");
    setTip(null);
    if (active) resetDraft(active);
  }, [active, resetDraft]);

  const skip = useCallback(() => {
    if (!active) return;
    press("skip");
    setSkipped((previous) => ({ ...previous, [active.id]: true }));
    setSpoken(`Skipped ${active.title}.`);
    onSkip?.(active);
    setMode("view");
    setTip(null);
    const next = visible.find((item) => item.id !== active.id);
    if (next) select(next.id, "fade");
  }, [active, visible, press, select, onSkip]);

  const undo = useCallback(() => {
    if (!last) return;
    const record = last;
    setDecided((previous) => omit(previous, record.item.id));
    setLeaving((previous) => omit(previous, record.item.id));
    setGhost((previous) => (previous && previous.item.id === record.item.id ? null : previous));
    setChip(null);
    setLast(null);
    setMode("view");
    setTip(null);
    setCurrent(record.item.id);
    setEnter({ kind: "fade", delay: "0ms" });
    setSpoken(`Restored ${record.item.title}. ${formatCount(open.length + 1)} left.`);
    onUndo?.(record.item, record.result);
  }, [last, open.length, onUndo]);

  const stops = useMemo(() => {
    const list: Array<{ key: string; span: ReviewSpan }> = [];
    const collect = (text: ReviewText | undefined, prefix: string) => {
      if (!text || typeof text === "string") return;
      text.forEach((part, index) => {
        if (isFlag(part)) list.push({ key: `${prefix}:${index}`, span: part });
      });
    };
    if (!active) return list;
    (active.fields ?? NO_FIELDS).forEach((field) => collect(field.value, `field-${field.label}`));
    collect(active.body, "body");
    list.push(...fileFlagStops(active));
    return list;
  }, [active]);

  const nextFlag = useCallback(() => {
    if (stops.length === 0) return;
    const index = stops.findIndex((stop) => stop.key === tip?.key);
    const next = stops[(index + 1) % stops.length]!;
    const node = flagNodes.current.get(next.key);
    if (!node) return;
    openTip(next.key, next.span, node);
    node.focus();
  }, [stops, tip, openTip]);

  const chooseFilter = useCallback(
    (next: ReviewFilter) => {
      setValue(next);
      setEnter({ kind: "fade", delay: "0ms" });
    },
    [setValue],
  );

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const key = event.key;
    const command = event.metaKey || event.ctrlKey;
    if (command && key.toLowerCase() === "z") {
      event.preventDefault();
      undo();
      return;
    }
    if (command && key === "Enter" && mode === "edit") {
      event.preventDefault();
      save();
      return;
    }
    if (key === "Escape") {
      if (mode !== "view") {
        event.preventDefault();
        event.stopPropagation();
        cancel();
        return;
      }
      if (tip) setTip(null);
      return;
    }
    if (command || event.altKey) return;
    const target = event.target;
    if (target instanceof Element && target.closest("textarea, input")) return;
    if (mode === "reason") {
      if (/^[1-9]$/.test(key)) {
        const reason = reasons[Number(key) - 1];
        if (reason) {
          event.preventDefault();
          reject(reason);
        }
      }
      return;
    }
    if (mode === "edit") return;
    switch (key.toLowerCase()) {
      case "a":
        event.preventDefault();
        approve();
        return;
      case "e":
        event.preventDefault();
        startEdit();
        return;
      case "r":
        event.preventDefault();
        reject();
        return;
      case "s":
        event.preventDefault();
        skip();
        return;
      case "j":
      case "arrowdown":
        event.preventDefault();
        move(1);
        return;
      case "k":
      case "arrowup":
        event.preventDefault();
        move(-1);
        return;
      case "f":
        event.preventDefault();
        nextFlag();
        return;
      case "z":
        event.preventDefault();
        undo();
        return;
      default:
        return;
    }
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const target = event.target;
    const onControl =
      target instanceof Element && target.closest("button, a, input, textarea, mark, select");
    if (!onControl) focusRoot();
  };

  const editable = Boolean(active && (active.body || (active.fields?.length ?? 0) > 0));

  useImperativeHandle(
    ref,
    () => ({
      approve,
      reject,
      edit: startEdit,
      setDraft,
      save,
      cancel,
      skip,
      next: () => move(1),
      previous: () => move(-1),
      undo,
      peek: (index: number | null) => {
        if (index === null) {
          setTip(null);
          return;
        }
        const stop = stops[index];
        if (!stop) return;
        const node = flagNodes.current.get(stop.key);
        if (!node) return;
        openTip(stop.key, stop.span, node);
      },
      select: (id: string) => select(id, "fade"),
    }),
    [approve, reject, startEdit, save, cancel, skip, move, undo, stops, openTip, select],
  );

  useEffect(() => {
    if (mode === "edit") editorRef.current?.focus();
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- switching items keeps mode at "edit" but mounts a fresh editor that still needs focus
  }, [mode, active?.id]);

  const renderText = useCallback(
    (text: ReviewText | undefined, prefix: string): ReactNode => {
      if (text === undefined) return null;
      if (typeof text === "string") return text;
      return text.map((part, index) => {
        if (typeof part === "string") return part;
        const key = `${prefix}:${index}`;
        const on = tip?.key === key;
        return (
          <mark
            key={key}
            className="ui-rvcc__flag"
            tabIndex={0}
            data-on={on ? "" : undefined}
            aria-label={flagLabel(part)}
            aria-describedby={on ? describedBy : undefined}
            ref={(node) => register(key, node)}
            onFocus={(event) => openTip(key, part, event.currentTarget)}
            onBlur={closeTip}
            onMouseEnter={(event) => openTip(key, part, event.currentTarget)}
            onMouseLeave={closeTip}
          >
            {part.text}
          </mark>
        );
      });
    },
    [tip, describedBy, register, openTip, closeTip],
  );

  const renderDetail = (item: ReviewItem, ghosting = false) => {
    const fields = item.fields ?? NO_FIELDS;
    const body = item.body;
    const isEditing = !ghosting && mode === "edit" && active?.id === item.id;
    const files = item.files ?? [];
    const steps = item.steps ?? NO_STEPS;
    const sources = item.sources ?? NO_SOURCES;
    const parts: ReactNode[] = [];
    if (fields.length > 0) {
      parts.push(
        <dl className="ui-rvcc__fields" key="fields">
          {fields.map((field) => (
            <div key={field.label}>
              <dt>{field.label}</dt>
              <dd>
                {isEditing ? (
                  <Input
                    unstyled
                    className="ui-rvcc__input"
                    value={draftFields[field.label] ?? textOf(field.value)}
                    onValueChange={(next) =>
                      setDraftFields((previous) => ({
                        ...previous,
                        [field.label]: next,
                      }))
                    }
                  />
                ) : (
                  renderText(field.value, `field-${field.label}`)
                )}
              </dd>
            </div>
          ))}
        </dl>,
      );
    }
    if (body !== undefined) {
      const bodyText = textOf(body);
      const mirror = insertion(bodyText, draft);
      parts.push(
        <div className="ui-rvcc__body" key="body" data-format={item.format ?? "text"}>
          {item.bodyLabel ? <span className="ui-rvcc__body-label">{item.bodyLabel}</span> : null}
          {isEditing ? (
            <div className="ui-rvcc__editor">
              <div className="ui-rvcc__mirror" aria-hidden="true">
                {mirror.head}
                {mirror.ins ? <span className="ui-rvcc__ins">{mirror.ins}</span> : null}
                {mirror.tail}
              </div>
              <Textarea
                unstyled
                ref={editorRef}
                value={draft}
                onValueChange={(next) => setDraft(next)}
                aria-label={item.bodyLabel ?? "Proposed text"}
              />
            </div>
          ) : (
            <div className="ui-rvcc__text">{renderText(body, "body")}</div>
          )}
        </div>,
      );
    }
    if (files.length > 0) {
      parts.push(
        <DiffFiles
          key="files"
          files={files}
          itemId={item.id}
          tipKey={ghosting ? null : (tip?.key ?? null)}
          onOpen={ghosting ? () => undefined : openTip}
          onClose={ghosting ? () => undefined : closeTip}
          register={ghosting ? () => undefined : register}
          describedBy={ghosting ? undefined : describedBy}
        />,
      );
    }
    if (steps.length > 0) {
      parts.push(
        <ol className="ui-rvcc__steps" key="steps">
          {steps.map((step, index) => (
            <li
              className="ui-rvcc__step"
              data-flagged={step.flag ? "" : undefined}
              key={`${step.title}:${step.tool ?? ""}`}
            >
              <span className="ui-rvcc__step-n">{index + 1}</span>
              <div className="ui-rvcc__step-main">
                <span className="ui-rvcc__step-title">{step.title}</span>
                {step.tool || step.icon ? (
                  <span className="ui-rvcc__step-tool">
                    {step.icon}
                    {step.tool}
                  </span>
                ) : null}
                {step.detail ? <div className="ui-rvcc__step-detail">{step.detail}</div> : null}
              </div>
            </li>
          ))}
        </ol>,
      );
    }

    return (
      <div
        className="ui-rvcc__detail"
        data-enter={ghosting ? undefined : enter.kind}
        data-ghost={ghosting ? "" : undefined}
        aria-hidden={ghosting ? true : undefined}
        style={withVars({ "--d": ghosting ? "0ms" : enter.delay })}
        ref={
          ghosting
            ? undefined
            : (node) => {
                detailRef.current = node;
              }
        }
      >
        <div className="ui-rvcc__who">
          <span
            className="ui-rvcc__avatar"
            data-logo={item.icon ? "" : undefined}
            aria-hidden="true"
          >
            {item.icon ?? initials(item.agent)}
          </span>
          <div className="ui-rvcc__meta">
            <span className="ui-rvcc__name">
              <span className="ui-rvcc__agent">{item.agent}</span>
              {item.risk !== "low" ? (
                <span className="ui-rvcc__risk" data-risk={item.risk}>
                  {RISK_WORDS[item.risk]}
                </span>
              ) : null}
            </span>
            {item.model ? <span className="ui-rvcc__model">{item.model}</span> : null}
          </div>
        </div>
        <div className="ui-rvcc__ask">
          <h3 className="ui-rvcc__title">{item.title}</h3>
        </div>
        {item.reasoning ? (
          <p className="ui-rvcc__why">
            <b>Why</b> {item.reasoning}
          </p>
        ) : null}
        <section
          className="ui-rvcc__proposal"
          aria-label={`Proposal: ${item.type}`}
          data-editing={isEditing ? "" : undefined}
        >
          {parts}
        </section>
        {sources.length > 0 ? (
          <div className="ui-rvcc__foot">
            <ul className="ui-rvcc__sources" aria-label="Sources">
              {sources.map((source) => (
                <li key={source} title={source}>
                  <span className="ui-rvcc__source">
                    <span className="ui-rvcc__source-icon" aria-hidden="true">
                      <SourceIcon />
                    </span>
                    <span className="ui-rvcc__source-label">{source}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    );
  };

  const actionBar = (
    <div className="ui-rvcc__actions" data-mode={mode}>
      {mode === "reason" ? (
        <div className="ui-rvcc__btns" role="group" aria-label="Why reject it?">
          <span className="ui-rvcc__why-label">Why?</span>
          {reasons.map((reason, index) => (
            <Button
              unstyled
              type="button"
              className="ui-rvcc__reason"
              key={reason}
              data-pressed={pressed === `reason-${index}` ? "" : undefined}
              aria-keyshortcuts={String(index + 1)}
              onClick={() => reject(reason)}
            >
              <span className="ui-rvcc__kbd">{index + 1}</span>
              <span>{reason}</span>
            </Button>
          ))}
          <Button
            unstyled
            type="button"
            className="ui-rvcc__cancel"
            onClick={cancel}
            aria-label="Cancel"
          >
            Esc
          </Button>
        </div>
      ) : (
        <div className="ui-rvcc__btns">
          <Button
            unstyled
            type="button"
            className="ui-rvcc__btn"
            data-primary=""
            data-tone="approved"
            data-pressed={pressed === "approve" ? "" : undefined}
            aria-keyshortcuts="A"
            disabled={!active}
            onClick={approve}
          >
            <CheckIcon />
            <span>Approve</span>
            <kbd className="ui-rvcc__kbd">A</kbd>
          </Button>
          <Button
            unstyled
            type="button"
            className="ui-rvcc__btn"
            data-pressed={pressed === "edit" ? "" : undefined}
            aria-keyshortcuts="E"
            disabled={!editable}
            onClick={startEdit}
          >
            <EditIcon />
            <span>Edit</span>
            <kbd className="ui-rvcc__kbd">E</kbd>
          </Button>
          <Button
            unstyled
            type="button"
            className="ui-rvcc__btn"
            data-danger=""
            data-tone="rejected"
            data-pressed={pressed === "reject" ? "" : undefined}
            aria-keyshortcuts="R"
            disabled={!active}
            onClick={() => reject()}
          >
            <CrossIcon />
            <span>Reject</span>
            <kbd className="ui-rvcc__kbd">R</kbd>
          </Button>
          <Button
            unstyled
            type="button"
            className="ui-rvcc__btn"
            data-pressed={pressed === "skip" ? "" : undefined}
            aria-keyshortcuts="S"
            disabled={visible.length < 2}
            onClick={skip}
          >
            <ChevronIcon />
            <span>Skip</span>
            <kbd className="ui-rvcc__kbd">S</kbd>
          </Button>
        </div>
      )}
      {chip && mode !== "reason" ? (
        <div className="ui-rvcc__undo" data-decision={chip.result.decision}>
          <span className="ui-rvcc__undo-text">
            {chip.result.decision === "approved" ? <CheckIcon /> : <CrossIcon />}
            {chip.result.decision === "approved" ? "Approved" : "Rejected"}
          </span>
          <Button
            unstyled
            type="button"
            className="ui-rvcc__undo-btn"
            data-pressed={pressed === "undo" ? "" : undefined}
            aria-keyshortcuts="Z"
            data-decision={chip.result.decision}
            onClick={undo}
          >
            Undo
            <kbd className="ui-rvcc__kbd">Z</kbd>
          </Button>
        </div>
      ) : null}
    </div>
  );

  return (
    <div
      ref={rootRef}
      className={cn("ui-rvcc", className)}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
    >
      <header className="ui-rvcc__head">
        <span className="ui-rvcc__mark" aria-hidden="true">
          <MarkIcon />
        </span>
        <span className="ui-rvcc__heading" title={title}>
          {title}
        </span>
        <span className="ui-rvcc__progress">
          <span
            className="ui-rvcc__track"
            data-live={open.length > 0 ? "" : undefined}
            aria-hidden="true"
          >
            <span className="ui-rvcc__fill" style={{ width: `${percent}%` }} />
          </span>
          <span className="ui-rvcc__count">
            <b>{formatCount(done)}</b>
            {" of "}
            {formatCount(totalCount)}
            {" reviewed"}
          </span>
        </span>
        {oldest ? (
          <span className="ui-rvcc__oldest">
            {"oldest "}
            <b data-sla={slaState}>{waitWords(oldestAge)}</b>
          </span>
        ) : null}
      </header>
      <div className="ui-rvcc__card">
        <div className="ui-rvcc__queue">
          <div className="ui-rvcc__queue-head">
            <div className="ui-rvcc__filters" role="group" aria-label="Filter the queue">
              {FILTERS.map((entry) => (
                <Button
                  unstyled
                  type="button"
                  className="ui-rvcc__filter"
                  key={entry.id}
                  aria-pressed={value === entry.id}
                  onClick={() => chooseFilter(entry.id)}
                >
                  {entry.label}
                  <span className="ui-rvcc__filter-count">{formatCount(counts[entry.id])}</span>
                </Button>
              ))}
            </div>
          </div>
          <ul className="ui-rvcc__list" aria-label="Queue">
            {rows.length === 0 ? (
              <li className="ui-rvcc__none">{open.length === 0 ? "Nothing left" : "No matches"}</li>
            ) : null}
            {rows.map((item, index) => {
              const arrival = arrivals[item.id];
              const delay = arrival?.delay ?? rowDelay(index);
              const leavingResult = leaving[item.id] ? decided[item.id] : undefined;
              const isCurrent = active?.id === item.id;
              const waiting = waitWords(Math.max(0, clock - item.createdAt));
              return (
                <li
                  className="ui-rvcc__item"
                  key={item.id}
                  data-enter={arrival?.kind ?? "first"}
                  data-leaving={leavingResult ? "" : undefined}
                  data-decision={leavingResult?.decision}
                  style={withVars({ "--d": delay })}
                >
                  <Button
                    unstyled
                    type="button"
                    className="ui-rvcc__row"
                    data-risk={item.risk}
                    aria-current={isCurrent ? "true" : undefined}
                    aria-label={rowLabel(item, waiting)}
                    tabIndex={isCurrent ? 0 : -1}
                    onClick={() => select(item.id, "fade")}
                    onFocus={() => {
                      if (current !== item.id) setCurrent(item.id);
                    }}
                  >
                    <span
                      className="ui-rvcc__avatar"
                      data-logo={item.icon ? "" : undefined}
                      aria-hidden="true"
                    >
                      {item.icon ?? initials(item.agent)}
                    </span>
                    <span className="ui-rvcc__row-main">
                      <span className="ui-rvcc__row-top">
                        <span className="ui-rvcc__row-title" dir="auto" title={item.title}>
                          {item.title}
                        </span>
                        {leavingResult ? (
                          <span
                            className="ui-rvcc__row-done"
                            data-decision={leavingResult.decision}
                          >
                            {leavingResult.decision === "approved" ? <CheckIcon /> : <CrossIcon />}
                          </span>
                        ) : (
                          <span
                            className="ui-rvcc__wait"
                            data-sla={
                              Math.max(0, clock - item.createdAt) >= sla
                                ? "over"
                                : Math.max(0, clock - item.createdAt) >= sla * 0.75
                                  ? "near"
                                  : undefined
                            }
                          >
                            {waiting}
                          </span>
                        )}
                      </span>
                      <span className="ui-rvcc__row-meta">
                        {skipped[item.id] ? (
                          <span className="ui-rvcc__skipped">Skipped</span>
                        ) : null}
                        <span className="ui-rvcc__tag" dir="auto" title={item.type}>
                          {item.type}
                        </span>
                      </span>
                    </span>
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="ui-rvcc__main">
          <div className="ui-rvcc__stage" ref={stageRef}>
            {ghost ? renderDetail(ghost.item, true) : null}
            {active ? (
              renderDetail(active)
            ) : (
              <div
                className="ui-rvcc__empty"
                data-after={decidedCount > 0 ? "" : undefined}
                style={withVars({ "--d": "0ms" })}
              >
                <span className="ui-rvcc__empty-mark" aria-hidden="true">
                  <CheckIcon />
                </span>
                <b>{open.length > 0 ? "Nothing matches this filter" : "All caught up"}</b>
                <span>
                  {open.length > 0
                    ? `${formatCount(open.length)} more in the queue under All`
                    : `${formatCount(done)} of ${formatCount(totalCount)} reviewed – new items from your agents show up here`}
                </span>
              </div>
            )}
            {tip ? (
              <div
                className="ui-rvcc__tip"
                id={tipId}
                role="tooltip"
                data-side={tip.side}
                style={withVars({
                  left: `${tip.left}px`,
                  top: tip.top === undefined ? undefined : `${tip.top}px`,
                  bottom: tip.bottom === undefined ? undefined : `${tip.bottom}px`,
                  "--x": `${tip.x}px`,
                })}
              >
                <span className="ui-rvcc__tip-head">
                  <NoteIcon />
                  Agent's note
                </span>
                <p>{tip.note}</p>
                {tip.source ? <span className="ui-rvcc__tip-source">{tip.source}</span> : null}
              </div>
            ) : null}
          </div>
          {actionBar}
        </div>
      </div>
      <div className="ui-rvcc__sr" aria-live="polite" aria-atomic="true">
        {spoken}
      </div>
    </div>
  );
}
