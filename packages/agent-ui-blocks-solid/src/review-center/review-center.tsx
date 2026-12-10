/* oxlint-disable typescript/no-unnecessary-type-assertion typescript/no-unsafe-type-assertion */

import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onSettled,
  untrack,
  type Accessor,
} from "solid-js";
import type { JSX } from "@solidjs/web";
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
import { Button } from "@danzatsu/agent-ui-solid/button";
import { Input } from "@danzatsu/agent-ui-solid/input";
import { Textarea } from "@danzatsu/agent-ui-solid/textarea";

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
  icon?: JSX.Element;
  detail?: string;
  flag?: boolean;
}

export interface ReviewItem {
  id: string;
  title: string;
  agent: string;
  model?: string;
  icon?: JSX.Element;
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
  ref?: { current: ReviewCenterHandle | null } | ((handle: ReviewCenterHandle | null) => void);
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
function tokenize(text: string): JSX.Element[] {
  const nodes: JSX.Element[] = [];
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
    nodes.push(kind ? <span data-tok={kind}>{raw ?? ""}</span> : (raw ?? ""));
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

function DiffFiles(props: DiffFilesProps): JSX.Element {
  return (
    <div class="ui-rvcc__code">
      <For each={props.files}>
        {(file, fileIndex) => {
          const lines = parseDiff(file);
          const added = file.added ?? lines.filter((line) => line.kind === "add").length;
          const removed = file.removed ?? lines.filter((line) => line.kind === "del").length;
          const slash = file.path.lastIndexOf("/");
          const dir = slash === -1 ? "" : file.path.slice(0, slash + 1);
          const name = slash === -1 ? file.path : file.path.slice(slash + 1);
          const flags = file.flags ?? [];
          return (
            <div class="ui-rvcc__file">
              <div class="ui-rvcc__file-head">
                <span class="ui-rvcc__path" title={file.path}>
                  {dir ? <span class="ui-rvcc__dir">{dir}</span> : null}
                  {name}
                </span>
                <span class="ui-rvcc__count-add">+{added}</span>
                <span class="ui-rvcc__count-del">−{removed}</span>
              </div>
              {lines.length > 0 ? (
                <div class="ui-rvcc__diff">
                  <For each={lines}>
                    {(line, lineIndex) => {
                      if (line.kind === "hunk") {
                        return <span class="ui-rvcc__hunk">{line.text}</span>;
                      }
                      const key = `${props.itemId}-${fileIndex()}-${lineIndex()}`;
                      return (
                        <span class="ui-rvcc__line" data-diff={line.kind}>
                          <span class="ui-rvcc__ln">
                            {line.kind === "del" ? <span class="ui-rvcc__sign">−</span> : null}
                            {line.kind === "add" ? <span class="ui-rvcc__sign">+</span> : null}
                            {line.number}
                          </span>
                          <span class="ui-rvcc__src">
                            {renderLine(
                              line.text,
                              flags,
                              key,
                              () => props.tipKey,
                              props.onOpen,
                              props.onClose,
                              props.register,
                              () => props.describedBy,
                            )}
                          </span>
                        </span>
                      );
                    }}
                  </For>
                </div>
              ) : null}
            </div>
          );
        }}
      </For>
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
  tipKey: Accessor<string | null>,
  onOpen: (key: string, span: ReviewSpan, node: HTMLElement) => void,
  onClose: () => void,
  register: (key: string, node: HTMLElement | null) => void,
  describedBy: Accessor<string | undefined>,
): JSX.Element[] {
  const hits = lineFlagHits(text, flags);
  if (hits.length === 0) return [<span>{tokenize(text)}</span>];
  const nodes: JSX.Element[] = [];
  let cursor = 0;
  hits.forEach((hit) => {
    if (hit.at > cursor) {
      nodes.push(<span>{tokenize(text.slice(cursor, hit.at))}</span>);
    }
    const key = `${keyBase}-${hit.index}`;
    nodes.push(
      <mark
        class="ui-rvcc__flag"
        tabindex={0}
        data-on={tipKey() === key ? "" : undefined}
        aria-label={flagLabel(hit.span)}
        aria-describedby={tipKey() === key ? describedBy() : undefined}
        ref={(node) => register(key, node)}
        onFocusIn={(event) => onOpen(key, hit.span, event.currentTarget)}
        onFocusOut={onClose}
        onMouseEnter={(event) => onOpen(key, hit.span, event.currentTarget)}
        onMouseLeave={onClose}
      >
        {hit.span.text}
      </mark>,
    );
    cursor = hit.at + hit.span.text.length;
  });
  if (cursor < text.length) nodes.push(<span>{tokenize(text.slice(cursor))}</span>);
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

export function ReviewCenter(props: ReviewCenterProps): JSX.Element {
  const uid = createUniqueId();
  const clock = useNow(
    () => true,
    () => props.now,
  );
  const defaultFilterValue = untrack(() =>
    props.defaultFilter === undefined ? "all" : props.defaultFilter,
  );
  const [value, setValue] = useChange(
    () => props.filter,
    defaultFilterValue,
    (next) => props.onFilterChange?.(next),
  );
  const reviewed = (): number => (props.reviewed === undefined ? 0 : props.reviewed);
  const sla = (): number => (props.sla === undefined ? 1_800_000 : props.sla);
  const lowConfidence = (): number =>
    props.lowConfidence === undefined ? 0.7 : props.lowConfidence;
  const reasons = (): string[] => (props.reasons === undefined ? DEFAULT_REASONS : props.reasons);
  const order = (): ReviewOrder => (props.order === undefined ? "risk" : props.order);
  const title = (): string => (props.title === undefined ? "Review center" : props.title);

  const [decided, setDecided] = createSignal<Record<string, ReviewResult>>({});
  const [skipped, setSkipped] = createSignal<Record<string, true>>({});
  const [leaving, setLeaving] = createSignal<Record<string, true>>({});
  const [current, setCurrent] = createSignal<string | null>(
    untrack(() => props.items[0]?.id ?? null),
  );
  const [mode, setMode] = createSignal<"view" | "edit" | "reason">("view");
  const [draft, setDraft] = createSignal("");
  const [draftFields, setDraftFields] = createSignal<Record<string, string>>({});
  const [last, setLast] = createSignal<DecisionRecord | null>(null);
  const [chip, setChip] = createSignal<DecisionRecord | null>(null);
  const [ghost, setGhost] = createSignal<DecisionRecord | null>(null);
  const [enter, setEnter] = createSignal<{ kind: EnterKind; delay: string }>({
    kind: "first",
    delay: "0ms",
  });
  const [tip, setTip] = createSignal<Tip | null>(null);
  const [pressed, setPressed] = createSignal<string | null>(null);
  const [spoken, setSpoken] = createSignal("");
  const [arrivals, setArrivals] = createSignal<Record<string, { kind: EnterKind; delay: string }>>(
    {},
  );

  let rootRef: HTMLDivElement | undefined;
  let detailRef: HTMLDivElement | undefined;
  let editorRef: HTMLTextAreaElement | undefined;
  const flagNodes = new Map<string, HTMLElement>();
  const present = new Set<string>(untrack(() => props.items.map((item) => item.id)));
  const everSeen = new Set<string>(untrack(() => props.items.map((item) => item.id)));
  const timers: number[] = [];

  const later = (fn: () => void, ms: number): void => {
    const id = window.setTimeout(fn, ms);
    timers.push(id);
  };

  createEffect(
    () => props.items,
    (items) => {
      const fresh = items.filter((item) => !present.has(item.id));
      if (fresh.length === 0) return undefined;
      present.clear();
      for (const item of items) present.add(item.id);
      const returning = new Set(
        fresh.filter((item) => everSeen.has(item.id)).map((item) => item.id),
      );
      for (const item of items) everSeen.add(item.id);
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
      return undefined;
    },
  );

  const open = createMemo(() => {
    const decidedNow = decided();
    return props.items.filter((item) => !decidedNow[item.id]);
  });
  const pending = createMemo(() => {
    const decidedNow = decided();
    const leavingNow = leaving();
    return props.items.filter((item) => !decidedNow[item.id] || leavingNow[item.id]);
  });

  const matches = (item: ReviewItem): boolean => {
    if (value() === "high") return item.risk === "high";
    if (value() === "unsure") return item.confidence < lowConfidence();
    return true;
  };

  const sortItems = (list: ReviewItem[]): ReviewItem[] => {
    const orderNow = order();
    if (orderNow === "given") return list;
    return [...list].toSorted((left, right) => {
      if (orderNow === "oldest") return left.createdAt - right.createdAt;
      const risk = RISK_WEIGHT[left.risk] - RISK_WEIGHT[right.risk];
      return risk === 0 ? left.createdAt - right.createdAt : risk;
    });
  };

  const visible = createMemo(() => sortItems(open().filter(matches)));
  const rows = createMemo(() => sortItems(pending().filter(matches)));
  const active = createMemo(() => {
    const list = visible();
    const id = current();
    return list.find((item) => item.id === id) ?? list[0] ?? null;
  });

  const decidedCount = (): number => Object.keys(decided()).length;
  const totalCount = (): number => props.total ?? reviewed() + props.items.length;
  const done = (): number => reviewed() + decidedCount();
  const percent = (): number => {
    const full = totalCount();
    return full > 0 ? Math.min(100, (done() / full) * 100) : 0;
  };

  const oldest = createMemo(() => {
    let oldestItem: ReviewItem | null = null;
    for (const item of open()) {
      if (!oldestItem || item.createdAt < oldestItem.createdAt) oldestItem = item;
    }
    return oldestItem;
  });
  const oldestAge = (): number => {
    const item = oldest();
    return item ? Math.max(0, clock() - item.createdAt) : 0;
  };
  const slaState = (): "over" | "near" | undefined => {
    const age = oldestAge();
    return age >= sla() ? "over" : age >= sla() * 0.75 ? "near" : undefined;
  };

  const counts = createMemo(() => {
    const list = open();
    const limit = lowConfidence();
    return {
      all: list.length,
      high: list.filter((item) => item.risk === "high").length,
      unsure: list.filter((item) => item.confidence < limit).length,
    };
  });

  const tipId = `${uid}-tip`;
  const describedBy = (): string | undefined => (tip() ? tipId : undefined);

  const register = (key: string, node: HTMLElement | null): void => {
    if (node) flagNodes.set(key, node);
    else flagNodes.delete(key);
  };

  const openTip = (key: string, span: ReviewSpan, node: HTMLElement): void => {
    const detail = detailRef;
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
  };

  const closeTip = (): void => {
    setTip(null);
  };

  const press = (key: string): void => {
    setPressed(() => key);
    later(() => setPressed((held) => (held === key ? null : held)), PRESS_MS);
  };

  const resetDraft = (item: ReviewItem): void => {
    setDraft(() => textOf(item.body));
    setDraftFields(
      Object.fromEntries(
        (item.fields ?? NO_FIELDS).map((field) => [field.label, textOf(field.value)]),
      ),
    );
  };

  const focusRoot = (): void => {
    rootRef?.focus();
  };

  const select = (id: string, kind: EnterKind = "fade"): void => {
    setCurrent(() => id);
    setEnter({ kind, delay: "0ms" });
    setMode("view");
    setTip(null);
  };

  const move = (step: number): void => {
    const list = visible();
    if (list.length === 0) return;
    const index = list.findIndex((item) => item.id === active()?.id);
    const nextIndex = Math.min(list.length - 1, Math.max(0, (index < 0 ? 0 : index) + step));
    const next = list[nextIndex];
    if (!next) return;
    select(next.id, step > 0 ? "down" : "up");
  };

  const finish = (item: ReviewItem, result: ReviewResult, verb: string): void => {
    const left = Math.max(0, open().length - 1);
    setDecided((previous) => ({ ...previous, [item.id]: result }));
    setSkipped((previous) => omit(previous, item.id));
    setLeaving((previous) => ({ ...previous, [item.id]: true }));
    setLast({ item, result });
    setChip({ item, result });
    setGhost({ item, result });
    setMode("view");
    setTip(null);
    setDraft(() => "");
    setDraftFields({});
    setEnter({ kind: "decide", delay: "0ms" });
    setSpoken(`${verb} ${item.title}. ${formatCount(left)} left.`);
    const next = visible().find((entry) => entry.id !== item.id);
    if (next) setCurrent(() => next.id);
    else setCurrent(null);
    later(() => setLeaving((previous) => omit(previous, item.id)), LEAVE_MS);
    later(
      () =>
        setGhost((previous) =>
          previous && previous.item.id === item.id && previous.result === result ? null : previous,
        ),
      GHOST_MS,
    );
    later(
      () =>
        setChip((previous) =>
          previous && previous.item.id === item.id && previous.result === result ? null : previous,
        ),
      CHIP_MS,
    );
    props.onDecide?.(item, result);
  };

  const approve = (): void => {
    const item = active();
    if (!item) return;
    press("approve");
    if (mode() === "edit") {
      const text = draft().trim();
      const edited = text.length > 0 && text !== textOf(item.body).trim();
      finish(
        item,
        edited ? { decision: "approved", text, fields: item.fields } : { decision: "approved" },
        edited ? "Edited and approved" : "Approved",
      );
      return;
    }
    finish(item, { decision: "approved" }, "Approved");
  };

  const reject = (reason?: string): void => {
    const item = active();
    if (!item) return;
    press("reject");
    if (!reason) {
      setMode((held) => (held === "reason" ? "view" : "reason"));
      return;
    }
    finish(item, { decision: "rejected", reason }, "Rejected");
  };

  const startEdit = (): void => {
    const item = active();
    if (!item) return;
    if (!item.body && !(item.fields?.length ?? 0)) return;
    resetDraft(item);
    setMode("edit");
    setEnter({ kind: "fade", delay: "0ms" });
    setTip(null);
  };

  const save = (): void => {
    const item = active();
    if (!item) return;
    if (mode() !== "edit") return;
    const original = textOf(item.body);
    const draftNow = draft();
    const fieldsNow = draftFields();
    const changedFields = (item.fields ?? NO_FIELDS)
      .filter((field) => fieldsNow[field.label] !== textOf(field.value))
      .map((field) => ({ label: field.label, value: fieldsNow[field.label] ?? "" }));
    const text = draftNow !== original ? draftNow : undefined;
    finish(
      item,
      {
        decision: "approved",
        text,
        fields: changedFields.length > 0 ? changedFields : undefined,
      },
      text !== undefined || changedFields.length > 0 ? "Edited and approved" : "Approved",
    );
  };

  const cancel = (): void => {
    setMode("view");
    setTip(null);
    const item = active();
    if (item) resetDraft(item);
  };

  const skip = (): void => {
    const item = active();
    if (!item) return;
    press("skip");
    setSkipped((previous) => ({ ...previous, [item.id]: true }));
    setSpoken(`Skipped ${item.title}.`);
    props.onSkip?.(item);
    setMode("view");
    setTip(null);
    const next = visible().find((entry) => entry.id !== item.id);
    if (next) select(next.id, "fade");
  };

  const undo = (): void => {
    const record = last();
    if (!record) return;
    const left = open().length + 1;
    setDecided((previous) => omit(previous, record.item.id));
    setLeaving((previous) => omit(previous, record.item.id));
    setGhost((previous) => (previous && previous.item.id === record.item.id ? null : previous));
    setChip(null);
    setLast(null);
    setMode("view");
    setTip(null);
    setCurrent(() => record.item.id);
    setEnter({ kind: "fade", delay: "0ms" });
    setSpoken(`Restored ${record.item.title}. ${formatCount(left)} left.`);
    props.onUndo?.(record.item, record.result);
  };

  const stops = createMemo(() => {
    const list: Array<{ key: string; span: ReviewSpan }> = [];
    const collect = (text: ReviewText | undefined, prefix: string): void => {
      if (!text || typeof text === "string") return;
      text.forEach((part, index) => {
        if (isFlag(part)) list.push({ key: `${prefix}:${index}`, span: part });
      });
    };
    const item = active();
    if (!item) return list;
    (item.fields ?? NO_FIELDS).forEach((field) => collect(field.value, `field-${field.label}`));
    collect(item.body, "body");
    list.push(...fileFlagStops(item));
    return list;
  });

  const nextFlag = (): void => {
    const list = stops();
    if (list.length === 0) return;
    const currentTip = tip();
    const index = list.findIndex((stop) => stop.key === currentTip?.key);
    const next = list[(index + 1) % list.length]!;
    const node = flagNodes.get(next.key);
    if (!node) return;
    openTip(next.key, next.span, node);
    node.focus();
  };

  const chooseFilter = (next: ReviewFilter): void => {
    setValue(next);
    setEnter({ kind: "fade", delay: "0ms" });
  };

  const onKeyDown = (event: KeyboardEvent & { currentTarget: HTMLDivElement }): void => {
    const key = event.key;
    const command = event.metaKey || event.ctrlKey;
    if (command && key.toLowerCase() === "z") {
      event.preventDefault();
      undo();
      return;
    }
    if (command && key === "Enter" && mode() === "edit") {
      event.preventDefault();
      save();
      return;
    }
    if (key === "Escape") {
      if (mode() !== "view") {
        event.preventDefault();
        event.stopPropagation();
        cancel();
        return;
      }
      if (tip()) setTip(null);
      return;
    }
    if (command || event.altKey) return;
    const target = event.target;
    if (target instanceof Element && target.closest("textarea, input")) return;
    if (mode() === "reason") {
      if (/^[1-9]$/.test(key)) {
        const reason = reasons()[Number(key) - 1];
        if (reason) {
          event.preventDefault();
          reject(reason);
        }
      }
      return;
    }
    if (mode() === "edit") return;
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

  const onPointerDown = (event: PointerEvent & { currentTarget: HTMLDivElement }): void => {
    const target = event.target;
    const onControl =
      target instanceof Element && target.closest("button, a, input, textarea, mark, select");
    if (!onControl) focusRoot();
  };

  const editable = (): boolean => {
    const item = active();
    return Boolean(item && (item.body || (item.fields?.length ?? 0) > 0));
  };

  onSettled(() => {
    const handle: ReviewCenterHandle = {
      approve,
      reject,
      edit: startEdit,
      setDraft: (text) => setDraft(() => text),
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
        const stop = stops()[index];
        if (!stop) return;
        const node = flagNodes.get(stop.key);
        if (!node) return;
        openTip(stop.key, stop.span, node);
      },
      select: (id) => select(id, "fade"),
    };
    const target = props.ref;
    if (typeof target === "function") target(handle);
    else if (target) target.current = handle;
    return () => {
      for (const id of timers) window.clearTimeout(id);
      timers.length = 0;
      if (typeof target === "function") target(null);
      else if (target) target.current = null;
    };
  });

  createEffect(
    () => [mode(), active()?.id] as const,
    ([nextMode]) => {
      if (nextMode === "edit") editorRef?.focus();
      return undefined;
    },
  );

  const renderText = (text: ReviewText | undefined, prefix: string): JSX.Element => {
    if (text === undefined) return null as unknown as JSX.Element;
    if (typeof text === "string") return text;
    return text.map((part, index) => {
      if (typeof part === "string") return part;
      const key = `${prefix}:${index}`;
      return (
        <mark
          class="ui-rvcc__flag"
          tabindex={0}
          data-on={tip()?.key === key ? "" : undefined}
          aria-label={flagLabel(part)}
          aria-describedby={tip()?.key === key ? describedBy() : undefined}
          ref={(node) => register(key, node)}
          onFocusIn={(event) => openTip(key, part, event.currentTarget)}
          onFocusOut={closeTip}
          onMouseEnter={(event) => openTip(key, part, event.currentTarget)}
          onMouseLeave={closeTip}
        >
          {part.text}
        </mark>
      );
    }) as unknown as JSX.Element;
  };

  const renderDetail = (item: ReviewItem, ghosting = false): JSX.Element => {
    const fields = item.fields ?? NO_FIELDS;
    const body = item.body;
    const isEditing = (): boolean => !ghosting && mode() === "edit" && active()?.id === item.id;
    const files = item.files ?? [];
    const steps = item.steps ?? NO_STEPS;
    const sources = item.sources ?? NO_SOURCES;
    const parts: JSX.Element[] = [];
    if (fields.length > 0) {
      parts.push(
        <dl class="ui-rvcc__fields">
          <For each={fields}>
            {(field) => (
              <div>
                <dt>{field.label}</dt>
                <dd>
                  {isEditing() ? (
                    <Input
                      unstyled
                      class="ui-rvcc__input"
                      value={draftFields()[field.label] ?? textOf(field.value)}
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
            )}
          </For>
        </dl>,
      );
    }
    if (body !== undefined) {
      const bodyText = textOf(body);
      const mirror = (): { head: string; ins: string; tail: string } =>
        insertion(bodyText, draft());
      parts.push(
        <div class="ui-rvcc__body" data-format={item.format ?? "text"}>
          {item.bodyLabel ? <span class="ui-rvcc__body-label">{item.bodyLabel}</span> : null}
          {isEditing() ? (
            <div class="ui-rvcc__editor">
              <div class="ui-rvcc__mirror" aria-hidden="true">
                {mirror().head}
                {mirror().ins ? <span class="ui-rvcc__ins">{mirror().ins}</span> : null}
                {mirror().tail}
              </div>
              <Textarea
                unstyled
                ref={(node) => {
                  editorRef = node;
                }}
                value={draft()}
                onValueChange={(next) => setDraft(() => next)}
                aria-label={item.bodyLabel ?? "Proposed text"}
              />
            </div>
          ) : (
            <div class="ui-rvcc__text">{renderText(body, "body")}</div>
          )}
        </div>,
      );
    }
    if (files.length > 0) {
      parts.push(
        <DiffFiles
          files={files}
          itemId={item.id}
          tipKey={ghosting ? null : (tip()?.key ?? null)}
          onOpen={ghosting ? () => undefined : openTip}
          onClose={ghosting ? () => undefined : closeTip}
          register={ghosting ? () => undefined : register}
          describedBy={ghosting ? undefined : describedBy()}
        />,
      );
    }
    if (steps.length > 0) {
      parts.push(
        <ol class="ui-rvcc__steps">
          <For each={steps}>
            {(step, index) => (
              <li class="ui-rvcc__step" data-flagged={step.flag ? "" : undefined}>
                <span class="ui-rvcc__step-n">{index() + 1}</span>
                <div class="ui-rvcc__step-main">
                  <span class="ui-rvcc__step-title">{step.title}</span>
                  {step.tool || step.icon ? (
                    <span class="ui-rvcc__step-tool">
                      {step.icon}
                      {step.tool}
                    </span>
                  ) : null}
                  {step.detail ? <div class="ui-rvcc__step-detail">{step.detail}</div> : null}
                </div>
              </li>
            )}
          </For>
        </ol>,
      );
    }

    return (
      <div
        class="ui-rvcc__detail"
        data-enter={ghosting ? undefined : enter().kind}
        data-ghost={ghosting ? "" : undefined}
        aria-hidden={ghosting ? "true" : undefined}
        style={withVars({ "--d": ghosting ? "0ms" : enter().delay })}
        ref={
          ghosting
            ? undefined
            : (node) => {
                detailRef = node;
              }
        }
      >
        <div class="ui-rvcc__who">
          <span class="ui-rvcc__avatar" data-logo={item.icon ? "" : undefined} aria-hidden="true">
            {item.icon ?? initials(item.agent)}
          </span>
          <div class="ui-rvcc__meta">
            <span class="ui-rvcc__name">
              <span class="ui-rvcc__agent">{item.agent}</span>
              {item.risk !== "low" ? (
                <span class="ui-rvcc__risk" data-risk={item.risk}>
                  {RISK_WORDS[item.risk]}
                </span>
              ) : null}
            </span>
            {item.model ? <span class="ui-rvcc__model">{item.model}</span> : null}
          </div>
        </div>
        <div class="ui-rvcc__ask">
          <h3 class="ui-rvcc__title">{item.title}</h3>
        </div>
        {item.reasoning ? (
          <p class="ui-rvcc__why">
            <b>Why</b> {item.reasoning}
          </p>
        ) : null}
        <section
          class="ui-rvcc__proposal"
          aria-label={`Proposal: ${item.type}`}
          data-editing={isEditing() ? "" : undefined}
        >
          {parts}
        </section>
        {sources.length > 0 ? (
          <div class="ui-rvcc__foot">
            <ul class="ui-rvcc__sources" aria-label="Sources">
              <For each={sources}>
                {(source) => (
                  <li title={source}>
                    <span class="ui-rvcc__source">
                      <span class="ui-rvcc__source-icon" aria-hidden="true">
                        <SourceIcon />
                      </span>
                      <span class="ui-rvcc__source-label">{source}</span>
                    </span>
                  </li>
                )}
              </For>
            </ul>
          </div>
        ) : null}
      </div>
    );
  };

  const actionBar = (
    <div class="ui-rvcc__actions" data-mode={mode()}>
      {mode() === "reason" ? (
        <div class="ui-rvcc__btns" role="group" aria-label="Why reject it?">
          <span class="ui-rvcc__why-label">Why?</span>
          <For each={reasons()}>
            {(reason, index) => (
              <Button
                unstyled
                type="button"
                class="ui-rvcc__reason"
                data-pressed={pressed() === `reason-${index()}` ? "" : undefined}
                aria-keyshortcuts={String(index() + 1)}
                onClick={() => reject(reason)}
              >
                <span class="ui-rvcc__kbd">{index() + 1}</span>
                <span>{reason}</span>
              </Button>
            )}
          </For>
          <Button
            unstyled
            type="button"
            class="ui-rvcc__cancel"
            onClick={cancel}
            aria-label="Cancel"
          >
            Esc
          </Button>
        </div>
      ) : (
        <div class="ui-rvcc__btns">
          <Button
            unstyled
            type="button"
            class="ui-rvcc__btn"
            data-primary=""
            data-tone="approved"
            data-pressed={pressed() === "approve" ? "" : undefined}
            aria-keyshortcuts="A"
            disabled={!active()}
            onClick={approve}
          >
            <CheckIcon />
            <span>Approve</span>
            <kbd class="ui-rvcc__kbd">A</kbd>
          </Button>
          <Button
            unstyled
            type="button"
            class="ui-rvcc__btn"
            data-pressed={pressed() === "edit" ? "" : undefined}
            aria-keyshortcuts="E"
            disabled={!editable()}
            onClick={startEdit}
          >
            <EditIcon />
            <span>Edit</span>
            <kbd class="ui-rvcc__kbd">E</kbd>
          </Button>
          <Button
            unstyled
            type="button"
            class="ui-rvcc__btn"
            data-danger=""
            data-tone="rejected"
            data-pressed={pressed() === "reject" ? "" : undefined}
            aria-keyshortcuts="R"
            disabled={!active()}
            onClick={() => reject()}
          >
            <CrossIcon />
            <span>Reject</span>
            <kbd class="ui-rvcc__kbd">R</kbd>
          </Button>
          <Button
            unstyled
            type="button"
            class="ui-rvcc__btn"
            data-pressed={pressed() === "skip" ? "" : undefined}
            aria-keyshortcuts="S"
            disabled={visible().length < 2}
            onClick={skip}
          >
            <ChevronIcon />
            <span>Skip</span>
            <kbd class="ui-rvcc__kbd">S</kbd>
          </Button>
        </div>
      )}
      {chip() && mode() !== "reason" ? (
        <div class="ui-rvcc__undo" data-decision={chip()!.result.decision}>
          <span class="ui-rvcc__undo-text">
            {chip()!.result.decision === "approved" ? <CheckIcon /> : <CrossIcon />}
            {chip()!.result.decision === "approved" ? "Approved" : "Rejected"}
          </span>
          <Button
            unstyled
            type="button"
            class="ui-rvcc__undo-btn"
            data-pressed={pressed() === "undo" ? "" : undefined}
            aria-keyshortcuts="Z"
            data-decision={chip()!.result.decision}
            onClick={undo}
          >
            Undo
            <kbd class="ui-rvcc__kbd">Z</kbd>
          </Button>
        </div>
      ) : null}
    </div>
  );

  return (
    <div
      ref={(node) => {
        rootRef = node;
      }}
      class={cn("ui-rvcc", props.className)}
      tabindex={-1}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
    >
      <header class="ui-rvcc__head">
        <span class="ui-rvcc__mark" aria-hidden="true">
          <MarkIcon />
        </span>
        <span class="ui-rvcc__heading" title={title()}>
          {title()}
        </span>
        <span class="ui-rvcc__progress">
          <span
            class="ui-rvcc__track"
            data-live={open().length > 0 ? "" : undefined}
            aria-hidden="true"
          >
            <span class="ui-rvcc__fill" style={{ width: `${percent()}%` }} />
          </span>
          <span class="ui-rvcc__count">
            <b>{formatCount(done())}</b>
            {" of "}
            {formatCount(totalCount())}
            {" reviewed"}
          </span>
        </span>
        {oldest() ? (
          <span class="ui-rvcc__oldest">
            {"oldest "}
            <b data-sla={slaState()}>{waitWords(oldestAge())}</b>
          </span>
        ) : null}
      </header>
      <div class="ui-rvcc__card">
        <div class="ui-rvcc__queue">
          <div class="ui-rvcc__queue-head">
            <div class="ui-rvcc__filters" role="group" aria-label="Filter the queue">
              <For each={FILTERS}>
                {(entry) => (
                  <Button
                    unstyled
                    type="button"
                    class="ui-rvcc__filter"
                    aria-pressed={value() === entry.id ? "true" : "false"}
                    onClick={() => chooseFilter(entry.id)}
                  >
                    {entry.label}
                    <span class="ui-rvcc__filter-count">{formatCount(counts()[entry.id])}</span>
                  </Button>
                )}
              </For>
            </div>
          </div>
          <ul class="ui-rvcc__list" aria-label="Queue">
            {rows().length === 0 ? (
              <li class="ui-rvcc__none">{open().length === 0 ? "Nothing left" : "No matches"}</li>
            ) : null}
            <For each={rows()}>
              {(item, index) => {
                const leavingResult = (): ReviewResult | undefined =>
                  leaving()[item.id] ? decided()[item.id] : undefined;
                const isCurrent = (): boolean => active()?.id === item.id;
                const waited = (): number => Math.max(0, clock() - item.createdAt);
                return (
                  <li
                    class="ui-rvcc__item"
                    data-enter={arrivals()[item.id]?.kind ?? "first"}
                    data-leaving={leavingResult() ? "" : undefined}
                    data-decision={leavingResult()?.decision}
                    style={withVars({
                      "--d": arrivals()[item.id]?.delay ?? rowDelay(index()),
                    })}
                  >
                    <Button
                      unstyled
                      type="button"
                      class="ui-rvcc__row"
                      data-risk={item.risk}
                      aria-current={isCurrent() ? "true" : undefined}
                      aria-label={rowLabel(item, waitWords(waited()))}
                      tabindex={isCurrent() ? 0 : -1}
                      onClick={() => select(item.id, "fade")}
                      onFocusIn={() => {
                        if (current() !== item.id) setCurrent(() => item.id);
                      }}
                    >
                      <span
                        class="ui-rvcc__avatar"
                        data-logo={item.icon ? "" : undefined}
                        aria-hidden="true"
                      >
                        {item.icon ?? initials(item.agent)}
                      </span>
                      <span class="ui-rvcc__row-main">
                        <span class="ui-rvcc__row-top">
                          <span class="ui-rvcc__row-title" dir="auto" title={item.title}>
                            {item.title}
                          </span>
                          {leavingResult() ? (
                            <span
                              class="ui-rvcc__row-done"
                              data-decision={leavingResult()!.decision}
                            >
                              {leavingResult()!.decision === "approved" ? (
                                <CheckIcon />
                              ) : (
                                <CrossIcon />
                              )}
                            </span>
                          ) : (
                            <span
                              class="ui-rvcc__wait"
                              data-sla={
                                waited() >= sla()
                                  ? "over"
                                  : waited() >= sla() * 0.75
                                    ? "near"
                                    : undefined
                              }
                            >
                              {waitWords(waited())}
                            </span>
                          )}
                        </span>
                        <span class="ui-rvcc__row-meta">
                          {skipped()[item.id] ? (
                            <span class="ui-rvcc__skipped">Skipped</span>
                          ) : null}
                          <span class="ui-rvcc__tag" dir="auto" title={item.type}>
                            {item.type}
                          </span>
                        </span>
                      </span>
                    </Button>
                  </li>
                );
              }}
            </For>
          </ul>
        </div>
        <div class="ui-rvcc__main">
          <div class="ui-rvcc__stage">
            <Show when={ghost()} keyed>
              {(record) => renderDetail(record.item, true)}
            </Show>
            <Show
              when={active()}
              keyed
              fallback={
                <div
                  class="ui-rvcc__empty"
                  data-after={decidedCount() > 0 ? "" : undefined}
                  style={withVars({ "--d": "0ms" })}
                >
                  <span class="ui-rvcc__empty-mark" aria-hidden="true">
                    <CheckIcon />
                  </span>
                  <b>{open().length > 0 ? "Nothing matches this filter" : "All caught up"}</b>
                  <span>
                    {open().length > 0
                      ? `${formatCount(open().length)} more in the queue under All`
                      : `${formatCount(done())} of ${formatCount(totalCount())} reviewed – new items from your agents show up here`}
                  </span>
                </div>
              }
            >
              {(item) => renderDetail(item)}
            </Show>
            <Show when={tip()} keyed>
              {(entry) => (
                <div
                  class="ui-rvcc__tip"
                  id={tipId}
                  role="tooltip"
                  data-side={entry.side}
                  style={withVars({
                    left: `${entry.left}px`,
                    top: entry.top === undefined ? undefined : `${entry.top}px`,
                    bottom: entry.bottom === undefined ? undefined : `${entry.bottom}px`,
                    "--x": `${entry.x}px`,
                  })}
                >
                  <span class="ui-rvcc__tip-head">
                    <NoteIcon />
                    Agent's note
                  </span>
                  <p>{entry.note}</p>
                  {entry.source ? <span class="ui-rvcc__tip-source">{entry.source}</span> : null}
                </div>
              )}
            </Show>
          </div>
          {actionBar}
        </div>
      </div>
      <div class="ui-rvcc__sr" aria-live="polite" aria-atomic="true">
        {spoken()}
      </div>
    </div>
  );
}
