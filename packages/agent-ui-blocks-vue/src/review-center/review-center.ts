import {
  computed,
  defineComponent,
  h,
  onUnmounted,
  shallowRef,
  useId,
  watch,
  type PropType,
  type VNode,
} from "vue";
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
import { Button } from "@danzatsu/agent-ui-vue/button";
import { Input } from "@danzatsu/agent-ui-vue/input";
import { Textarea } from "@danzatsu/agent-ui-vue/textarea";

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
  icon?: ReviewNode;
  detail?: string;
  flag?: boolean;
}

export type ReviewNode = VNode | string | number | ReviewNode[] | null | undefined;

export interface ReviewItem {
  id: string;
  title: string;
  agent: string;
  model?: string;
  icon?: ReviewNode;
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
function tokenize(text: string): ReviewNode[] {
  const nodes: ReviewNode[] = [];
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
    nodes.push(kind ? h("span", { key: `${index}-${raw}`, "data-tok": kind }, raw) : raw);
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

const DiffFiles = defineComponent({
  name: "ReviewCenterDiffFiles",
  props: {
    files: { type: Array as PropType<ReviewFile[]>, required: true },
    itemId: { type: String, required: true },
    tipKey: { type: String as PropType<string | null>, default: null },
    onOpen: { type: Function as PropType<DiffFilesProps["onOpen"]>, required: true },
    onClose: { type: Function as PropType<DiffFilesProps["onClose"]>, required: true },
    register: { type: Function as PropType<DiffFilesProps["register"]>, required: true },
    describedBy: { type: String as PropType<string | undefined>, default: undefined },
  },
  setup(props) {
    return () =>
      h(
        "div",
        { class: "ui-rvcc__code" },
        props.files.map((file, fileIndex) => {
          const lines = parseDiff(file);
          const added = file.added ?? lines.filter((line) => line.kind === "add").length;
          const removed = file.removed ?? lines.filter((line) => line.kind === "del").length;
          const slash = file.path.lastIndexOf("/");
          const dir = slash === -1 ? "" : file.path.slice(0, slash + 1);
          const name = slash === -1 ? file.path : file.path.slice(slash + 1);
          const flags = file.flags ?? [];
          return h("div", { class: "ui-rvcc__file", key: `${props.itemId}-${file.path}` }, [
            h("div", { class: "ui-rvcc__file-head" }, [
              h("span", { class: "ui-rvcc__path", title: file.path }, [
                dir ? h("span", { class: "ui-rvcc__dir" }, dir) : null,
                name,
              ]),
              h("span", { class: "ui-rvcc__count-add" }, `+${added}`),
              h("span", { class: "ui-rvcc__count-del" }, `−${removed}`),
            ]),
            lines.length > 0
              ? h(
                  "div",
                  { class: "ui-rvcc__diff" },
                  lines.map((line, lineIndex) => {
                    if (line.kind === "hunk") {
                      return h(
                        "span",
                        { class: "ui-rvcc__hunk", key: `${file.path}-hunk-${line.text}` },
                        line.text,
                      );
                    }
                    const key = `${props.itemId}-${fileIndex}-${lineIndex}`;
                    return h(
                      "span",
                      {
                        class: "ui-rvcc__line",
                        "data-diff": line.kind,
                        key: `${file.path}-${String(line.number ?? 0)}-${line.kind}`,
                      },
                      [
                        h("span", { class: "ui-rvcc__ln" }, [
                          line.kind === "del" ? h("span", { class: "ui-rvcc__sign" }, "−") : null,
                          line.kind === "add" ? h("span", { class: "ui-rvcc__sign" }, "+") : null,
                          line.number,
                        ]),
                        h("span", { class: "ui-rvcc__src" }, [
                          ...renderLine(
                            line.text,
                            flags,
                            key,
                            props.tipKey,
                            props.onOpen,
                            props.onClose,
                            props.register,
                            props.describedBy,
                          ),
                        ]),
                      ],
                    );
                  }),
                )
              : null,
          ]);
        }),
      );
  },
});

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
): ReviewNode[] {
  const hits = lineFlagHits(text, flags);
  if (hits.length === 0) return [h("span", { key: "plain" }, tokenize(text))];
  const nodes: ReviewNode[] = [];
  let cursor = 0;
  hits.forEach((hit) => {
    if (hit.at > cursor) {
      nodes.push(h("span", { key: `pre-${hit.index}` }, tokenize(text.slice(cursor, hit.at))));
    }
    const key = `${keyBase}-${hit.index}`;
    const active = tipKey === key;
    nodes.push(
      h(
        "mark",
        {
          key,
          class: "ui-rvcc__flag",
          tabindex: 0,
          "data-on": active ? "" : undefined,
          "aria-label": flagLabel(hit.span),
          "aria-describedby": active ? describedBy : undefined,
          ref: (node: unknown) => register(key, node as HTMLElement | null),
          onFocusin: (event: FocusEvent) =>
            onOpen(key, hit.span, event.currentTarget as HTMLElement),
          onFocusout: onClose,
          onMouseenter: (event: MouseEvent) =>
            onOpen(key, hit.span, event.currentTarget as HTMLElement),
          onMouseleave: onClose,
        },
        hit.span.text,
      ),
    );
    cursor = hit.at + hit.span.text.length;
  });
  if (cursor < text.length) nodes.push(h("span", { key: "post" }, tokenize(text.slice(cursor))));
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

export const ReviewCenter = defineComponent({
  name: "ReviewCenter",
  inheritAttrs: false,
  props: {
    items: { type: Array as PropType<ReviewItem[]>, required: true },
    onDecide: {
      type: Function as PropType<(item: ReviewItem, result: ReviewResult) => void>,
      default: undefined,
    },
    onUndo: {
      type: Function as PropType<(item: ReviewItem, result: ReviewResult) => void>,
      default: undefined,
    },
    onSkip: { type: Function as PropType<(item: ReviewItem) => void>, default: undefined },
    reviewed: { type: Number, default: 0 },
    total: { type: Number, default: undefined },
    sla: { type: Number, default: 1_800_000 },
    now: { type: Number, default: undefined },
    lowConfidence: { type: Number, default: 0.7 },
    reasons: { type: Array as PropType<string[]>, default: () => DEFAULT_REASONS },
    order: { type: String as PropType<ReviewOrder>, default: "risk" },
    filter: { type: String as PropType<ReviewFilter>, default: undefined },
    defaultFilter: { type: String as PropType<ReviewFilter>, default: "all" },
    onFilterChange: {
      type: Function as PropType<(filter: ReviewFilter) => void>,
      default: undefined,
    },
    title: { type: String, default: "Review center" },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs, expose }) {
    const uid = useId();
    const clock = useNow(
      () => true,
      () => props.now,
    );
    const [value, setValue] = useChange(
      () => props.filter,
      props.defaultFilter,
      (next) => props.onFilterChange?.(next),
    );
    const decided = shallowRef<Record<string, ReviewResult>>({});
    const skipped = shallowRef<Record<string, true>>({});
    const leaving = shallowRef<Record<string, true>>({});
    const current = shallowRef<string | null>(props.items[0]?.id ?? null);
    const mode = shallowRef<"view" | "edit" | "reason">("view");
    const draft = shallowRef("");
    const draftFields = shallowRef<Record<string, string>>({});
    const last = shallowRef<DecisionRecord | null>(null);
    const chip = shallowRef<DecisionRecord | null>(null);
    const ghost = shallowRef<DecisionRecord | null>(null);
    const enter = shallowRef<{ kind: EnterKind; delay: string }>({
      kind: "first",
      delay: "0ms",
    });
    const tip = shallowRef<Tip | null>(null);
    const pressed = shallowRef<string | null>(null);
    const spoken = shallowRef("");
    const arrivals = shallowRef<Record<string, { kind: EnterKind; delay: string }>>({});

    const rootRef = shallowRef<HTMLElement | null>(null);
    const detailRef = shallowRef<HTMLElement | null>(null);
    const editorRef = shallowRef<{ $el?: HTMLElement } | null>(null);
    const flagNodes = new Map<string, HTMLElement>();
    let present = new Set(props.items.map((item) => item.id));
    const everSeen = new Set(props.items.map((item) => item.id));
    let timers: number[] = [];

    const later = (fn: () => void, ms: number) => {
      const id = window.setTimeout(fn, ms);
      timers.push(id);
    };

    onUnmounted(() => {
      for (const id of timers) window.clearTimeout(id);
      timers = [];
    });

    watch(
      () => props.items,
      (items) => {
        const known = present;
        const fresh = items.filter((item) => !known.has(item.id));
        if (fresh.length === 0) return;
        present = new Set(items.map((item) => item.id));
        const returning = new Set(
          fresh.filter((item) => everSeen.has(item.id)).map((item) => item.id),
        );
        for (const item of items) everSeen.add(item.id);
        const next = { ...arrivals.value };
        fresh.forEach((item, index) => {
          next[item.id] = {
            kind: returning.has(item.id) ? "in" : "new",
            delay: `${index * 60}ms`,
          };
        });
        arrivals.value = next;
        later(() => {
          const after = { ...arrivals.value };
          for (const item of fresh) delete after[item.id];
          arrivals.value = after;
        }, 2600);
      },
      { immediate: true, flush: "post" },
    );

    const open = computed(() => props.items.filter((item) => !decided.value[item.id]));
    const pending = computed(() =>
      props.items.filter((item) => !decided.value[item.id] || leaving.value[item.id]),
    );

    const matches = (item: ReviewItem) => {
      if (value() === "high") return item.risk === "high";
      if (value() === "unsure") return item.confidence < props.lowConfidence;
      return true;
    };

    const sortItems = (list: ReviewItem[]) => {
      if (props.order === "given") return list;
      return [...list].toSorted((left, right) => {
        if (props.order === "oldest") return left.createdAt - right.createdAt;
        const risk = RISK_WEIGHT[left.risk] - RISK_WEIGHT[right.risk];
        return risk === 0 ? left.createdAt - right.createdAt : risk;
      });
    };

    const visible = computed(() => sortItems(open.value.filter(matches)));
    const rows = computed(() => sortItems(pending.value.filter(matches)));

    const active = computed(
      () => visible.value.find((item) => item.id === current.value) ?? visible.value[0] ?? null,
    );

    const decidedCount = computed(() => Object.keys(decided.value).length);
    const totalCount = computed(() => props.total ?? props.reviewed + props.items.length);
    const done = computed(() => props.reviewed + decidedCount.value);
    const percent = computed(() =>
      totalCount.value > 0 ? Math.min(100, (done.value / totalCount.value) * 100) : 0,
    );

    const oldest = computed(() => {
      let oldestItem: ReviewItem | null = null;
      for (const item of open.value) {
        if (!oldestItem || item.createdAt < oldestItem.createdAt) oldestItem = item;
      }
      return oldestItem;
    });
    const oldestAge = computed(() =>
      oldest.value ? Math.max(0, clock() - oldest.value.createdAt) : 0,
    );
    const slaState = computed(() =>
      oldestAge.value >= props.sla
        ? "over"
        : oldestAge.value >= props.sla * 0.75
          ? "near"
          : undefined,
    );

    const counts = computed(() => ({
      all: open.value.length,
      high: open.value.filter((item) => item.risk === "high").length,
      unsure: open.value.filter((item) => item.confidence < props.lowConfidence).length,
    }));

    const tipId = `${uid}-tip`;
    const describedBy = computed(() => (tip.value ? tipId : undefined));

    const register = (key: string, node: HTMLElement | null) => {
      if (node) flagNodes.set(key, node);
      else flagNodes.delete(key);
    };

    const openTip = (key: string, span: ReviewSpan, node: HTMLElement) => {
      const detail = detailRef.value;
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
      tip.value = {
        key,
        note: span.note ?? "The agent is unsure about this part.",
        source: span.source,
        left,
        x,
        side: above ? "above" : "below",
        top: above ? undefined : rect.bottom - box.top + 6,
        bottom: above ? box.bottom - rect.top + 6 : undefined,
      };
    };

    const closeTip = () => {
      tip.value = null;
    };

    const press = (key: string) => {
      pressed.value = key;
      later(() => {
        if (pressed.value === key) pressed.value = null;
      }, PRESS_MS);
    };

    const resetDraft = (item: ReviewItem) => {
      draft.value = textOf(item.body);
      draftFields.value = Object.fromEntries(
        (item.fields ?? NO_FIELDS).map((field) => [field.label, textOf(field.value)]),
      );
    };

    const focusRoot = () => {
      rootRef.value?.focus();
    };

    const select = (id: string, kind: EnterKind = "fade") => {
      current.value = id;
      enter.value = { kind, delay: "0ms" };
      mode.value = "view";
      tip.value = null;
    };

    const move = (step: number) => {
      if (visible.value.length === 0) return;
      const index = visible.value.findIndex((item) => item.id === active.value?.id);
      const nextIndex = Math.min(
        visible.value.length - 1,
        Math.max(0, (index < 0 ? 0 : index) + step),
      );
      const next = visible.value[nextIndex];
      if (!next) return;
      select(next.id, step > 0 ? "down" : "up");
    };

    const finish = (item: ReviewItem, result: ReviewResult, verb: string) => {
      const left = Math.max(0, open.value.length - 1);
      decided.value = { ...decided.value, [item.id]: result };
      skipped.value = omit(skipped.value, item.id);
      leaving.value = { ...leaving.value, [item.id]: true };
      last.value = { item, result };
      chip.value = { item, result };
      ghost.value = { item, result };
      mode.value = "view";
      tip.value = null;
      draft.value = "";
      draftFields.value = {};
      enter.value = { kind: "decide", delay: "0ms" };
      spoken.value = `${verb} ${item.title}. ${formatCount(left)} left.`;
      const next = visible.value.find((entry) => entry.id !== item.id);
      if (next) current.value = next.id;
      else current.value = null;
      later(() => {
        leaving.value = omit(leaving.value, item.id);
      }, LEAVE_MS);
      later(() => {
        const previous = ghost.value;
        if (previous && previous.item.id === item.id && previous.result === result) {
          ghost.value = null;
        }
      }, GHOST_MS);
      later(() => {
        const previous = chip.value;
        if (previous && previous.item.id === item.id && previous.result === result) {
          chip.value = null;
        }
      }, CHIP_MS);
      props.onDecide?.(item, result);
    };

    const approve = () => {
      const item = active.value;
      if (!item) return;
      press("approve");
      if (mode.value === "edit") {
        const text = draft.value.trim();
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

    const reject = (reason?: string) => {
      const item = active.value;
      if (!item) return;
      press("reject");
      if (!reason) {
        mode.value = mode.value === "reason" ? "view" : "reason";
        return;
      }
      finish(item, { decision: "rejected", reason }, "Rejected");
    };

    const startEdit = () => {
      const item = active.value;
      if (!item) return;
      if (!item.body && !(item.fields?.length ?? 0)) return;
      resetDraft(item);
      mode.value = "edit";
      enter.value = { kind: "fade", delay: "0ms" };
      tip.value = null;
    };

    const save = () => {
      const item = active.value;
      if (!item) return;
      if (mode.value !== "edit") return;
      const original = textOf(item.body);
      const changedFields = (item.fields ?? NO_FIELDS)
        .filter((field) => draftFields.value[field.label] !== textOf(field.value))
        .map((field) => ({ label: field.label, value: draftFields.value[field.label] ?? "" }));
      const text = draft.value !== original ? draft.value : undefined;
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

    const cancel = () => {
      mode.value = "view";
      tip.value = null;
      if (active.value) resetDraft(active.value);
    };

    const skip = () => {
      const item = active.value;
      if (!item) return;
      press("skip");
      skipped.value = { ...skipped.value, [item.id]: true };
      spoken.value = `Skipped ${item.title}.`;
      props.onSkip?.(item);
      mode.value = "view";
      tip.value = null;
      const next = visible.value.find((entry) => entry.id !== item.id);
      if (next) select(next.id, "fade");
    };

    const undo = () => {
      const record = last.value;
      if (!record) return;
      const left = open.value.length + 1;
      decided.value = omit(decided.value, record.item.id);
      leaving.value = omit(leaving.value, record.item.id);
      if (ghost.value && ghost.value.item.id === record.item.id) ghost.value = null;
      chip.value = null;
      last.value = null;
      mode.value = "view";
      tip.value = null;
      current.value = record.item.id;
      enter.value = { kind: "fade", delay: "0ms" };
      spoken.value = `Restored ${record.item.title}. ${formatCount(left)} left.`;
      props.onUndo?.(record.item, record.result);
    };

    const stops = computed(() => {
      const list: Array<{ key: string; span: ReviewSpan }> = [];
      const collect = (text: ReviewText | undefined, prefix: string) => {
        if (!text || typeof text === "string") return;
        text.forEach((part, index) => {
          if (isFlag(part)) list.push({ key: `${prefix}:${index}`, span: part });
        });
      };
      const item = active.value;
      if (!item) return list;
      (item.fields ?? NO_FIELDS).forEach((field) => collect(field.value, `field-${field.label}`));
      collect(item.body, "body");
      list.push(...fileFlagStops(item));
      return list;
    });

    const nextFlag = () => {
      if (stops.value.length === 0) return;
      const index = stops.value.findIndex((stop) => stop.key === tip.value?.key);
      const next = stops.value[(index + 1) % stops.value.length]!;
      const node = flagNodes.get(next.key);
      if (!node) return;
      openTip(next.key, next.span, node);
      node.focus();
    };

    const chooseFilter = (next: ReviewFilter) => {
      setValue(next);
      enter.value = { kind: "fade", delay: "0ms" };
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key;
      const command = event.metaKey || event.ctrlKey;
      if (command && key.toLowerCase() === "z") {
        event.preventDefault();
        undo();
        return;
      }
      if (command && key === "Enter" && mode.value === "edit") {
        event.preventDefault();
        save();
        return;
      }
      if (key === "Escape") {
        if (mode.value !== "view") {
          event.preventDefault();
          event.stopPropagation();
          cancel();
          return;
        }
        if (tip.value) tip.value = null;
        return;
      }
      if (command || event.altKey) return;
      const target = event.target;
      if (target instanceof Element && target.closest("textarea, input")) return;
      if (mode.value === "reason") {
        if (/^[1-9]$/.test(key)) {
          const reason = props.reasons[Number(key) - 1];
          if (reason) {
            event.preventDefault();
            reject(reason);
          }
        }
        return;
      }
      if (mode.value === "edit") return;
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

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      const onControl =
        target instanceof Element && target.closest("button, a, input, textarea, mark, select");
      if (!onControl) focusRoot();
    };

    const editable = computed(() =>
      Boolean(active.value && (active.value.body || (active.value.fields?.length ?? 0) > 0)),
    );

    expose({
      approve,
      reject,
      edit: startEdit,
      setDraft: (text: string) => {
        draft.value = text;
      },
      save,
      cancel,
      skip,
      next: () => move(1),
      previous: () => move(-1),
      undo,
      peek: (index: number | null) => {
        if (index === null) {
          tip.value = null;
          return;
        }
        const stop = stops.value[index];
        if (!stop) return;
        const node = flagNodes.get(stop.key);
        if (!node) return;
        openTip(stop.key, stop.span, node);
      },
      select: (id: string) => select(id, "fade"),
    } satisfies ReviewCenterHandle);

    watch(
      [mode, () => active.value?.id],
      () => {
        if (mode.value === "edit") {
          const editor = editorRef.value?.$el;
          editor?.focus?.();
        }
      },
      { flush: "post" },
    );

    const renderText = (text: ReviewText | undefined, prefix: string): ReviewNode => {
      if (text === undefined) return null;
      if (typeof text === "string") return text;
      return text.map((part, index) => {
        if (typeof part === "string") return part;
        const key = `${prefix}:${index}`;
        const on = tip.value?.key === key;
        return h(
          "mark",
          {
            key,
            class: "ui-rvcc__flag",
            tabindex: 0,
            "data-on": on ? "" : undefined,
            "aria-label": flagLabel(part),
            "aria-describedby": on ? describedBy.value : undefined,
            ref: (node: unknown) => register(key, node as HTMLElement | null),
            onFocusin: (event: FocusEvent) =>
              openTip(key, part, event.currentTarget as HTMLElement),
            onFocusout: closeTip,
            onMouseenter: (event: MouseEvent) =>
              openTip(key, part, event.currentTarget as HTMLElement),
            onMouseleave: closeTip,
          },
          part.text,
        );
      });
    };

    const renderDetail = (item: ReviewItem, ghosting = false): VNode => {
      const fields = item.fields ?? NO_FIELDS;
      const body = item.body;
      const isEditing = !ghosting && mode.value === "edit" && active.value?.id === item.id;
      const files = item.files ?? [];
      const steps = item.steps ?? NO_STEPS;
      const sources = item.sources ?? NO_SOURCES;
      const parts: ReviewNode[] = [];
      if (fields.length > 0) {
        parts.push(
          h(
            "dl",
            { class: "ui-rvcc__fields", key: "fields" },
            fields.map((field) =>
              h("div", { key: field.label }, [
                h("dt", null, field.label),
                h(
                  "dd",
                  null,
                  isEditing
                    ? h(Input, {
                        unstyled: true,
                        className: "ui-rvcc__input",
                        value: draftFields.value[field.label] ?? textOf(field.value),
                        onValueChange: (next: string) => {
                          draftFields.value = {
                            ...draftFields.value,
                            [field.label]: next,
                          };
                        },
                      })
                    : (renderText(field.value, `field-${field.label}`) as never),
                ),
              ]),
            ),
          ),
        );
      }
      if (body !== undefined) {
        const bodyText = textOf(body);
        const mirror = insertion(bodyText, draft.value);
        parts.push(
          h("div", { class: "ui-rvcc__body", key: "body", "data-format": item.format ?? "text" }, [
            item.bodyLabel ? h("span", { class: "ui-rvcc__body-label" }, item.bodyLabel) : null,
            isEditing
              ? h("div", { class: "ui-rvcc__editor" }, [
                  h("div", { class: "ui-rvcc__mirror", "aria-hidden": "true" }, [
                    mirror.head,
                    mirror.ins ? h("span", { class: "ui-rvcc__ins" }, mirror.ins) : null,
                    mirror.tail,
                  ]),
                  h(Textarea, {
                    unstyled: true,
                    ref: (node: unknown) => {
                      editorRef.value = node as { $el?: HTMLElement } | null;
                    },
                    value: draft.value,
                    onValueChange: (next: string) => {
                      draft.value = next;
                    },
                    "aria-label": item.bodyLabel ?? "Proposed text",
                  }),
                ])
              : h("div", { class: "ui-rvcc__text" }, renderText(body, "body") as never),
          ]),
        );
      }
      if (files.length > 0) {
        parts.push(
          h(DiffFiles, {
            key: "files",
            files,
            itemId: item.id,
            tipKey: ghosting ? null : (tip.value?.key ?? null),
            onOpen: ghosting ? () => undefined : openTip,
            onClose: ghosting ? () => undefined : closeTip,
            register: ghosting ? () => undefined : register,
            describedBy: ghosting ? undefined : describedBy.value,
          }),
        );
      }
      if (steps.length > 0) {
        parts.push(
          h(
            "ol",
            { class: "ui-rvcc__steps", key: "steps" },
            steps.map((step, index) =>
              h(
                "li",
                {
                  class: "ui-rvcc__step",
                  "data-flagged": step.flag ? "" : undefined,
                  key: `${step.title}:${step.tool ?? ""}`,
                },
                [
                  h("span", { class: "ui-rvcc__step-n" }, index + 1),
                  h("div", { class: "ui-rvcc__step-main" }, [
                    h("span", { class: "ui-rvcc__step-title" }, step.title),
                    step.tool || step.icon
                      ? h("span", { class: "ui-rvcc__step-tool" }, [step.icon, step.tool])
                      : null,
                    step.detail ? h("div", { class: "ui-rvcc__step-detail" }, step.detail) : null,
                  ]),
                ],
              ),
            ),
          ),
        );
      }

      return h(
        "div",
        {
          class: "ui-rvcc__detail",
          "data-enter": ghosting ? undefined : enter.value.kind,
          "data-ghost": ghosting ? "" : undefined,
          "aria-hidden": ghosting ? "true" : undefined,
          style: withVars({ "--d": ghosting ? "0ms" : enter.value.delay }),
          ref: ghosting
            ? undefined
            : (node: unknown) => {
                detailRef.value = node as HTMLElement | null;
              },
        },
        [
          h("div", { class: "ui-rvcc__who" }, [
            h(
              "span",
              {
                class: "ui-rvcc__avatar",
                "data-logo": item.icon ? "" : undefined,
                "aria-hidden": "true",
              },
              [item.icon ?? initials(item.agent)],
            ),
            h("div", { class: "ui-rvcc__meta" }, [
              h("span", { class: "ui-rvcc__name" }, [
                h("span", { class: "ui-rvcc__agent" }, item.agent),
                item.risk !== "low"
                  ? h(
                      "span",
                      { class: "ui-rvcc__risk", "data-risk": item.risk },
                      RISK_WORDS[item.risk],
                    )
                  : null,
              ]),
              item.model ? h("span", { class: "ui-rvcc__model" }, item.model) : null,
            ]),
          ]),
          h("div", { class: "ui-rvcc__ask" }, [h("h3", { class: "ui-rvcc__title" }, item.title)]),
          item.reasoning
            ? h("p", { class: "ui-rvcc__why" }, [h("b", null, "Why"), " ", item.reasoning])
            : null,
          h(
            "section",
            {
              class: "ui-rvcc__proposal",
              "aria-label": `Proposal: ${item.type}`,
              "data-editing": isEditing ? "" : undefined,
            },
            parts,
          ),
          sources.length > 0
            ? h("div", { class: "ui-rvcc__foot" }, [
                h(
                  "ul",
                  { class: "ui-rvcc__sources", "aria-label": "Sources" },
                  sources.map((source) =>
                    h("li", { key: source, title: source }, [
                      h("span", { class: "ui-rvcc__source" }, [
                        h("span", { class: "ui-rvcc__source-icon", "aria-hidden": "true" }, [
                          h(SourceIcon),
                        ]),
                        h("span", { class: "ui-rvcc__source-label" }, source),
                      ]),
                    ]),
                  ),
                ),
              ])
            : null,
        ],
      );
    };

    const renderActions = (): VNode =>
      h("div", { class: "ui-rvcc__actions", "data-mode": mode.value }, [
        mode.value === "reason"
          ? h("div", { class: "ui-rvcc__btns", role: "group", "aria-label": "Why reject it?" }, [
              h("span", { class: "ui-rvcc__why-label" }, "Why?"),
              ...props.reasons.map((reason, index) =>
                h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-rvcc__reason",
                    key: reason,
                    "data-pressed": pressed.value === `reason-${index}` ? "" : undefined,
                    "aria-keyshortcuts": String(index + 1),
                    onClick: () => reject(reason),
                  },
                  () => [h("span", { class: "ui-rvcc__kbd" }, index + 1), h("span", null, reason)],
                ),
              ),
              h(
                Button,
                {
                  unstyled: true,
                  type: "button",
                  className: "ui-rvcc__cancel",
                  "aria-label": "Cancel",
                  onClick: cancel,
                },
                () => "Esc",
              ),
            ])
          : h("div", { class: "ui-rvcc__btns" }, [
              h(
                Button,
                {
                  unstyled: true,
                  type: "button",
                  className: "ui-rvcc__btn",
                  "data-primary": "",
                  "data-tone": "approved",
                  "data-pressed": pressed.value === "approve" ? "" : undefined,
                  "aria-keyshortcuts": "A",
                  disabled: !active.value,
                  onClick: approve,
                },
                () => [
                  h(CheckIcon),
                  h("span", null, "Approve"),
                  h("kbd", { class: "ui-rvcc__kbd" }, "A"),
                ],
              ),
              h(
                Button,
                {
                  unstyled: true,
                  type: "button",
                  className: "ui-rvcc__btn",
                  "data-pressed": pressed.value === "edit" ? "" : undefined,
                  "aria-keyshortcuts": "E",
                  disabled: !editable.value,
                  onClick: startEdit,
                },
                () => [
                  h(EditIcon),
                  h("span", null, "Edit"),
                  h("kbd", { class: "ui-rvcc__kbd" }, "E"),
                ],
              ),
              h(
                Button,
                {
                  unstyled: true,
                  type: "button",
                  className: "ui-rvcc__btn",
                  "data-danger": "",
                  "data-tone": "rejected",
                  "data-pressed": pressed.value === "reject" ? "" : undefined,
                  "aria-keyshortcuts": "R",
                  disabled: !active.value,
                  onClick: () => reject(),
                },
                () => [
                  h(CrossIcon),
                  h("span", null, "Reject"),
                  h("kbd", { class: "ui-rvcc__kbd" }, "R"),
                ],
              ),
              h(
                Button,
                {
                  unstyled: true,
                  type: "button",
                  className: "ui-rvcc__btn",
                  "data-pressed": pressed.value === "skip" ? "" : undefined,
                  "aria-keyshortcuts": "S",
                  disabled: visible.value.length < 2,
                  onClick: skip,
                },
                () => [
                  h(ChevronIcon),
                  h("span", null, "Skip"),
                  h("kbd", { class: "ui-rvcc__kbd" }, "S"),
                ],
              ),
            ]),
        chip.value && mode.value !== "reason"
          ? h("div", { class: "ui-rvcc__undo", "data-decision": chip.value.result.decision }, [
              h("span", { class: "ui-rvcc__undo-text" }, [
                chip.value.result.decision === "approved" ? h(CheckIcon) : h(CrossIcon),
                chip.value.result.decision === "approved" ? "Approved" : "Rejected",
              ]),
              h(
                Button,
                {
                  unstyled: true,
                  type: "button",
                  className: "ui-rvcc__undo-btn",
                  "data-pressed": pressed.value === "undo" ? "" : undefined,
                  "aria-keyshortcuts": "Z",
                  "data-decision": chip.value.result.decision,
                  onClick: undo,
                },
                () => ["Undo", h("kbd", { class: "ui-rvcc__kbd" }, "Z")],
              ),
            ])
          : null,
      ]);

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = cn("ui-rvcc", props.className, attrClass as string | undefined);
      return h(
        "div",
        {
          ...rest,
          ref: rootRef,
          class: classValue,
          tabindex: -1,
          onKeydown: onKeyDown,
          onPointerdown: onPointerDown,
        },
        [
          h("header", { class: "ui-rvcc__head" }, [
            h("span", { class: "ui-rvcc__mark", "aria-hidden": "true" }, [h(MarkIcon)]),
            h("span", { class: "ui-rvcc__heading", title: props.title }, props.title),
            h("span", { class: "ui-rvcc__progress" }, [
              h(
                "span",
                {
                  class: "ui-rvcc__track",
                  "data-live": open.value.length > 0 ? "" : undefined,
                  "aria-hidden": "true",
                },
                [h("span", { class: "ui-rvcc__fill", style: { width: `${percent.value}%` } })],
              ),
              h("span", { class: "ui-rvcc__count" }, [
                h("b", null, formatCount(done.value)),
                " of ",
                formatCount(totalCount.value),
                " reviewed",
              ]),
            ]),
            oldest.value
              ? h("span", { class: "ui-rvcc__oldest" }, [
                  "oldest ",
                  h("b", { "data-sla": slaState.value }, waitWords(oldestAge.value)),
                ])
              : null,
          ]),
          h("div", { class: "ui-rvcc__card" }, [
            h("div", { class: "ui-rvcc__queue" }, [
              h("div", { class: "ui-rvcc__queue-head" }, [
                h(
                  "div",
                  { class: "ui-rvcc__filters", role: "group", "aria-label": "Filter the queue" },
                  FILTERS.map((entry) =>
                    h(
                      Button,
                      {
                        unstyled: true,
                        type: "button",
                        className: "ui-rvcc__filter",
                        key: entry.id,
                        "aria-pressed": value() === entry.id,
                        onClick: () => chooseFilter(entry.id),
                      },
                      () => [
                        entry.label,
                        h(
                          "span",
                          { class: "ui-rvcc__filter-count" },
                          formatCount(counts.value[entry.id]),
                        ),
                      ],
                    ),
                  ),
                ),
              ]),
              h("ul", { class: "ui-rvcc__list", "aria-label": "Queue" }, [
                rows.value.length === 0
                  ? h(
                      "li",
                      { class: "ui-rvcc__none" },
                      open.value.length === 0 ? "Nothing left" : "No matches",
                    )
                  : null,
                ...rows.value.map((item, index) => {
                  const arrival = arrivals.value[item.id];
                  const delay = arrival?.delay ?? rowDelay(index);
                  const leavingResult = leaving.value[item.id] ? decided.value[item.id] : undefined;
                  const isCurrent = active.value?.id === item.id;
                  const waiting = waitWords(Math.max(0, clock() - item.createdAt));
                  return h(
                    "li",
                    {
                      class: "ui-rvcc__item",
                      key: item.id,
                      "data-enter": arrival?.kind ?? "first",
                      "data-leaving": leavingResult ? "" : undefined,
                      "data-decision": leavingResult?.decision,
                      style: withVars({ "--d": delay }),
                    },
                    [
                      h(
                        Button,
                        {
                          unstyled: true,
                          type: "button",
                          className: "ui-rvcc__row",
                          "data-risk": item.risk,
                          "aria-current": isCurrent ? "true" : undefined,
                          "aria-label": rowLabel(item, waiting),
                          tabindex: isCurrent ? 0 : -1,
                          onClick: () => select(item.id, "fade"),
                          onFocus: () => {
                            if (current.value !== item.id) current.value = item.id;
                          },
                        },
                        () => [
                          h(
                            "span",
                            {
                              class: "ui-rvcc__avatar",
                              "data-logo": item.icon ? "" : undefined,
                              "aria-hidden": "true",
                            },
                            [item.icon ?? initials(item.agent)],
                          ),
                          h("span", { class: "ui-rvcc__row-main" }, [
                            h("span", { class: "ui-rvcc__row-top" }, [
                              h(
                                "span",
                                { class: "ui-rvcc__row-title", dir: "auto", title: item.title },
                                item.title,
                              ),
                              leavingResult
                                ? h(
                                    "span",
                                    {
                                      class: "ui-rvcc__row-done",
                                      "data-decision": leavingResult.decision,
                                    },
                                    [
                                      leavingResult.decision === "approved"
                                        ? h(CheckIcon)
                                        : h(CrossIcon),
                                    ],
                                  )
                                : h(
                                    "span",
                                    {
                                      class: "ui-rvcc__wait",
                                      "data-sla":
                                        Math.max(0, clock() - item.createdAt) >= props.sla
                                          ? "over"
                                          : Math.max(0, clock() - item.createdAt) >=
                                              props.sla * 0.75
                                            ? "near"
                                            : undefined,
                                    },
                                    waiting,
                                  ),
                            ]),
                            h("span", { class: "ui-rvcc__row-meta" }, [
                              skipped.value[item.id]
                                ? h("span", { class: "ui-rvcc__skipped" }, "Skipped")
                                : null,
                              h(
                                "span",
                                { class: "ui-rvcc__tag", dir: "auto", title: item.type },
                                item.type,
                              ),
                            ]),
                          ]),
                        ],
                      ),
                    ],
                  );
                }),
              ]),
            ]),
            h("div", { class: "ui-rvcc__main" }, [
              h("div", { class: "ui-rvcc__stage" }, [
                ghost.value ? renderDetail(ghost.value.item, true) : null,
                active.value
                  ? renderDetail(active.value)
                  : h(
                      "div",
                      {
                        class: "ui-rvcc__empty",
                        "data-after": decidedCount.value > 0 ? "" : undefined,
                        style: withVars({ "--d": "0ms" }),
                      },
                      [
                        h("span", { class: "ui-rvcc__empty-mark", "aria-hidden": "true" }, [
                          h(CheckIcon),
                        ]),
                        h(
                          "b",
                          null,
                          open.value.length > 0 ? "Nothing matches this filter" : "All caught up",
                        ),
                        h(
                          "span",
                          null,
                          open.value.length > 0
                            ? `${formatCount(open.value.length)} more in the queue under All`
                            : `${formatCount(done.value)} of ${formatCount(totalCount.value)} reviewed – new items from your agents show up here`,
                        ),
                      ],
                    ),
                tip.value
                  ? h(
                      "div",
                      {
                        class: "ui-rvcc__tip",
                        id: tipId,
                        role: "tooltip",
                        "data-side": tip.value.side,
                        style: withVars({
                          left: `${tip.value.left}px`,
                          top: tip.value.top === undefined ? undefined : `${tip.value.top}px`,
                          bottom:
                            tip.value.bottom === undefined ? undefined : `${tip.value.bottom}px`,
                          "--x": `${tip.value.x}px`,
                        }),
                      },
                      [
                        h("span", { class: "ui-rvcc__tip-head" }, [h(NoteIcon), "Agent's note"]),
                        h("p", null, tip.value.note),
                        tip.value.source
                          ? h("span", { class: "ui-rvcc__tip-source" }, tip.value.source)
                          : null,
                      ],
                    )
                  : null,
              ]),
              renderActions(),
            ]),
          ]),
          h(
            "div",
            { class: "ui-rvcc__sr", "aria-live": "polite", "aria-atomic": "true" },
            spoken.value,
          ),
        ],
      );
    };
  },
});
