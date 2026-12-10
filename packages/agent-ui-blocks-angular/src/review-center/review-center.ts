import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from "@angular/core";
import type { AfterViewChecked, OnInit } from "@angular/core";
import type { TemplateRef } from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { Input as UiInput } from "@ui-sdk/angular/input";
import { Textarea as UiTextarea } from "@ui-sdk/angular/textarea";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount } from "@danzatsu/agent-ui-core/lib/format";
import { cssText } from "../lib/css";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/review-center/review-center.css";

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
  icon?: TemplateRef<unknown>;
  detail?: string;
  flag?: boolean;
}

export interface ReviewItem {
  id: string;
  title: string;
  agent: string;
  model?: string;
  icon?: TemplateRef<unknown>;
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

interface Token {
  kind?: TokenKind;
  text: string;
}

function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;
  for (const match of text.matchAll(TOKEN_PATTERN)) {
    if (match.index > index) tokens.push({ text: text.slice(index, match.index) });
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
    tokens.push(kind ? { kind, text: raw } : { text: raw });
  }
  if (index < text.length) tokens.push({ text: text.slice(index) });
  return tokens;
}

interface PartView {
  key: string;
  text: string;
  span?: ReviewSpan;
  tokens?: Token[];
}

interface FieldView {
  label: string;
  text: string;
  parts: PartView[];
}

interface FileLineView {
  kind: DiffKind | "hunk";
  number?: number;
  text: string;
  parts: PartView[];
}

interface FileView {
  path: string;
  dir: string;
  name: string;
  added: number;
  removed: number;
  lines: FileLineView[];
}

interface StepView {
  title: string;
  tool?: string;
  icon?: TemplateRef<unknown>;
  detail?: string;
  flag: boolean;
  number: number;
}

interface BodyView {
  label?: string;
  format: string;
  text: string;
  parts: PartView[];
  mirror: { head: string; ins: string; tail: string };
}

interface DetailView {
  item: ReviewItem;
  editing: boolean;
  fields: FieldView[];
  body?: BodyView;
  files: FileView[];
  steps: StepView[];
  sources: string[];
  stops: Array<{ key: string; span: ReviewSpan }>;
}

function buildParts(text: ReviewText | undefined, prefix: string): PartView[] {
  if (text === undefined) return [];
  if (typeof text === "string") return text.length > 0 ? [{ key: prefix, text }] : [];
  return text.map((part, index) =>
    typeof part === "string"
      ? { key: `${prefix}:${index}`, text: part }
      : { key: `${prefix}:${index}`, text: part.text, span: part },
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

const MARK_OUTER =
  "M18.9905 19H19M18.9905 19C18.3678 19.6175 17.2393 19.4637 16.4479 19.4637C15.4765 19.4637 15.0087 19.6537 14.3154 20.347C13.7251 20.9374 12.9337 22 12 22C11.0663 22 10.2749 20.9374 9.68457 20.347C8.99128 19.6537 8.52349 19.4637 7.55206 19.4637C6.76068 19.4637 5.63218 19.6175 5.00949 19C4.38181 18.3776 4.53628 17.2444 4.53628 16.4479C4.53628 15.4414 4.31616 14.9786 3.59938 14.2618C2.53314 13.1956 2.00002 12.6624 2 12C2.00001 11.3375 2.53312 10.8044 3.59935 9.73817C4.2392 9.09832 4.53628 8.46428 4.53628 7.55206C4.53628 6.76065 4.38249 5.63214 5 5.00944C5.62243 4.38178 6.7556 4.53626 7.55208 4.53626C8.46427 4.53626 9.09832 4.2392 9.73815 3.59937C10.8044 2.53312 11.3375 2 12 2C12.6625 2 13.1956 2.53312 14.2618 3.59937C14.9015 4.23907 15.5355 4.53626 16.4479 4.53626C17.2393 4.53626 18.3679 4.38247 18.9906 5C19.6182 5.62243 19.4637 6.75559 19.4637 7.55206C19.4637 8.55858 19.6839 9.02137 20.4006 9.73817C21.4669 10.8044 22 11.3375 22 12C22 12.6624 21.4669 13.1956 20.4006 14.2618C19.6838 14.9786 19.4637 15.4414 19.4637 16.4479C19.4637 17.2444 19.6182 18.3776 18.9905 19Z";
const MARK_CHECK = "M9 12.8929C9 12.8929 10.2 13.5447 10.8 14.5C10.8 14.5 12.6 10.75 15 9.5";
const CHECK_PATH = "M5 14L8.5 17.5L19 6.5";
const EDIT_PATH_TOP =
  "M16.4249 4.60509L17.4149 3.6151C18.2351 2.79497 19.5648 2.79497 20.3849 3.6151C21.205 4.43524 21.205 5.76493 20.3849 6.58507L19.3949 7.57506M16.4249 4.60509L9.76558 11.2644C9.25807 11.772 8.89804 12.4078 8.72397 13.1041L8 16L10.8959 15.276C11.5922 15.102 12.228 14.7419 12.7356 14.2344L19.3949 7.57506M16.4249 4.60509L19.3949 7.57506";
const EDIT_PATH_BOTTOM =
  "M18.9999 13.5C18.9999 16.7875 18.9999 18.4312 18.092 19.5376C17.9258 19.7401 17.7401 19.9258 17.5375 20.092C16.4312 21 14.7874 21 11.4999 21H11C7.22876 21 5.34316 21 4.17159 19.8284C3.00003 18.6569 3 16.7712 3 13V12.5C3 9.21252 3 7.56879 3.90794 6.46244C4.07417 6.2599 4.2599 6.07417 4.46244 5.90794C5.56879 5 7.21252 5 10.5 5";
const CROSS_PATH = "M18 6L6.00081 17.9992M17.9992 18L6 6.00085";
const CHEVRON_PATH = "M9.00005 6C9.00005 6 15 10.4189 15 12C15 13.5812 9 18 9 18";
const SOURCE_PATH =
  "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12";
const UNDO_PATH_TOP = "M9 14L4 9L9 4";
const UNDO_PATH_BOTTOM = "M4 9H14.5C18.09 9 21 11.91 21 15.5V20";
const NOTE_PATH_ONE =
  "M12 2.5L13.7 8.7L19.9 10.4L13.7 12.1L12 18.3L10.3 12.1L4.1 10.4L10.3 8.7L12 2.5Z";
const NOTE_PATH_TWO =
  "M18.5 15.5L19.3 18.2L22 19L19.3 19.8L18.5 22.5L17.7 19.8L15 19L17.7 18.2L18.5 15.5Z";

let nextUid = 0;

@Component({
  selector: "dz-review-center",
  exportAs: "dzReviewCenter",
  imports: [NgTemplateOutlet, UiInput, UiTextarea],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      #root
      [attr.class]="rootClass()"
      tabindex="-1"
      (keydown)="onKeyDown($event)"
      (pointerdown)="onPointerDown($event)"
    >
      <header class="ui-rvcc__head">
        <span class="ui-rvcc__mark" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
            <path [attr.d]="markOuter" stroke="currentColor" strokeWidth="1.6" />
            <path
              [attr.d]="markCheck"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.6"
            />
          </svg>
        </span>
        <span class="ui-rvcc__heading" [attr.title]="title()">{{ title() }}</span><span
          class="ui-rvcc__progress"
          ><span
            class="ui-rvcc__track"
            [attr.data-live]="openItems().length > 0 ? '' : null"
            aria-hidden="true"
            ><span class="ui-rvcc__fill" [attr.style]="fillStyle()"></span></span
          ><span class="ui-rvcc__count"
            ><b>{{ formatCount(doneCount()) }}</b> of {{ formatCount(totalCount()) }} reviewed</span
          ></span
        >
        @if (oldest(); as oldestItem) {
          <span class="ui-rvcc__oldest"
            >oldest <b [attr.data-sla]="slaState()">{{ waitWords(oldestAge()) }}</b></span
          >
        }
      </header>
      <div class="ui-rvcc__card">
        <div class="ui-rvcc__queue">
          <div class="ui-rvcc__queue-head">
            <div class="ui-rvcc__filters" role="group" aria-label="Filter the queue">
              @for (entry of filters; track entry.id) {
                <button
                  type="button"
                  class="ui-rvcc__filter"
                  [attr.aria-pressed]="filterValue() === entry.id"
                  (click)="chooseFilter(entry.id)"
                >
                  {{ entry.label
                  }}<span class="ui-rvcc__filter-count">{{ formatCount(counts()[entry.id]) }}</span>
                </button>
              }
            </div>
          </div>
          <ul class="ui-rvcc__list" aria-label="Queue">
            @if (rows().length === 0) {
              <li class="ui-rvcc__none">
                {{ openItems().length === 0 ? "Nothing left" : "No matches" }}
              </li>
            }
            @for (item of rows(); track item.id; let index = $index) {
              <li
                class="ui-rvcc__item"
                [attr.data-enter]="arrivalOf(item.id)?.kind ?? 'first'"
                [attr.data-leaving]="leaving()[item.id] ? '' : null"
                [attr.data-decision]="leavingResultOf(item.id)?.decision ?? null"
                [attr.style]="rowStyle(item.id, index)"
              >
                <button
                  type="button"
                  class="ui-rvcc__row"
                  [attr.data-risk]="item.risk"
                  [attr.aria-current]="active()?.id === item.id ? 'true' : null"
                  [attr.aria-label]="rowLabelOf(item)"
                  [attr.tabindex]="active()?.id === item.id ? 0 : -1"
                  (click)="select(item.id)"
                  (focus)="focusRow(item.id)"
                >
                  <span
                    class="ui-rvcc__avatar"
                    [attr.data-logo]="item.icon ? '' : null"
                    aria-hidden="true"
                  >
                    @if (item.icon) {
                      <ng-container [ngTemplateOutlet]="item.icon" />
                    } @else {
                      {{ initialsOf(item.agent) }}
                    }
                  </span>
                  <span class="ui-rvcc__row-main">
                    <span class="ui-rvcc__row-top">
                      <span class="ui-rvcc__row-title" dir="auto" [attr.title]="item.title">{{
                        item.title
                      }}</span>
                      @if (leavingResultOf(item.id); as leavingResult) {
                        <span
                          class="ui-rvcc__row-done"
                          [attr.data-decision]="leavingResult.decision"
                        >
                          @if (leavingResult.decision === "approved") {
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                              <path
                                [attr.d]="checkPath"
                                stroke="currentColor"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth="1.8"
                              />
                            </svg>
                          } @else {
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                              <path
                                [attr.d]="crossPath"
                                stroke="currentColor"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth="1.8"
                              />
                            </svg>
                          }
                        </span>
                      } @else {
                        <span class="ui-rvcc__wait" [attr.data-sla]="waitStateOf(item)">{{
                          waitOf(item)
                        }}</span>
                      }
                    </span>
                    <span class="ui-rvcc__row-meta">
                      @if (skipped()[item.id]) {
                        <span class="ui-rvcc__skipped">Skipped</span>
                      }
                      <span class="ui-rvcc__tag" dir="auto" [attr.title]="item.type">{{
                        item.type
                      }}</span></span
                    >
                  </span>
                </button>
              </li>
            }
          </ul>
        </div>
        <div class="ui-rvcc__main">
          <div #stage class="ui-rvcc__stage">
            @if (ghostView(); as ghostDetail) {
              <ng-container
                [ngTemplateOutlet]="detail"
                [ngTemplateOutletContext]="{ view: ghostDetail, ghost: true }"
              />
            }
            @if (activeView(); as currentDetail) {
              <ng-container
                [ngTemplateOutlet]="detail"
                [ngTemplateOutletContext]="{ view: currentDetail, ghost: false }"
              />
            } @else {
              <div
                class="ui-rvcc__empty"
                [attr.data-after]="decidedCount() > 0 ? '' : null"
                [attr.style]="emptyStyle"
              >
                <span class="ui-rvcc__empty-mark" aria-hidden="true">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                    <path
                      [attr.d]="checkPath"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.8"
                    />
                  </svg>
                </span>
                <b>{{
                  openItems().length > 0 ? "Nothing matches this filter" : "All caught up"
                }}</b>
                <span>
                  {{
                    openItems().length > 0
                      ? formatCount(openItems().length) + " more in the queue under All"
                      : formatCount(doneCount()) +
                        " of " +
                        formatCount(totalCount()) +
                        " reviewed – new items from your agents show up here"
                  }}
                </span>
              </div>
            }
            @if (tip(); as activeTip) {
              <div
                class="ui-rvcc__tip"
                [id]="tipId"
                role="tooltip"
                [attr.data-side]="activeTip.side"
                [attr.style]="tipStyle(activeTip)"
              >
                <span class="ui-rvcc__tip-head">
                  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path [attr.d]="notePathOne" fill="currentColor" />
                    <path [attr.d]="notePathTwo" fill="currentColor" />
                  </svg>
                  Agent's note
                </span>
                <p>{{ activeTip.note }}</p>
                @if (activeTip.source) {
                  <span class="ui-rvcc__tip-source">{{ activeTip.source }}</span>
                }
              </div>
            }
          </div>
          <div class="ui-rvcc__actions" [attr.data-mode]="mode()">
            @if (mode() === "reason") {
              <div class="ui-rvcc__btns" role="group" aria-label="Why reject it?">
                <span class="ui-rvcc__why-label">Why?</span>
                @for (reason of reasons(); track reason; let index = $index) {
                  <button
                    type="button"
                    class="ui-rvcc__reason"
                    [attr.data-pressed]="pressed() === 'reason-' + index ? '' : null"
                    [attr.aria-keyshortcuts]="index + 1"
                    (click)="reject(reason)"
                  >
                    <span class="ui-rvcc__kbd">{{ index + 1 }}</span>
                    <span>{{ reason }}</span>
                  </button>
                }
                <button
                  type="button"
                  class="ui-rvcc__cancel"
                  aria-label="Cancel"
                  (click)="cancel()"
                >
                  Esc
                </button>
              </div>
            } @else {
              <div class="ui-rvcc__btns">
                <button
                  type="button"
                  class="ui-rvcc__btn"
                  data-primary=""
                  data-tone="approved"
                  [attr.data-pressed]="pressed() === 'approve' ? '' : null"
                  aria-keyshortcuts="A"
                  [disabled]="!active()"
                  (click)="approve()"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                    <path
                      [attr.d]="checkPath"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.8"
                    />
                  </svg>
                  <span>Approve</span>
                  <kbd class="ui-rvcc__kbd">A</kbd>
                </button>
                <button
                  type="button"
                  class="ui-rvcc__btn"
                  [attr.data-pressed]="pressed() === 'edit' ? '' : null"
                  aria-keyshortcuts="E"
                  [disabled]="!editable()"
                  (click)="startEdit()"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                    <path
                      [attr.d]="editPathTop"
                      stroke="currentColor"
                      strokeLinejoin="round"
                      strokeWidth="1.6"
                    />
                    <path
                      [attr.d]="editPathBottom"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.6"
                    />
                  </svg>
                  <span>Edit</span>
                  <kbd class="ui-rvcc__kbd">E</kbd>
                </button>
                <button
                  type="button"
                  class="ui-rvcc__btn"
                  data-danger=""
                  data-tone="rejected"
                  [attr.data-pressed]="pressed() === 'reject' ? '' : null"
                  aria-keyshortcuts="R"
                  [disabled]="!active()"
                  (click)="reject()"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                    <path
                      [attr.d]="crossPath"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.8"
                    />
                  </svg>
                  <span>Reject</span>
                  <kbd class="ui-rvcc__kbd">R</kbd>
                </button>
                <button
                  type="button"
                  class="ui-rvcc__btn"
                  [attr.data-pressed]="pressed() === 'skip' ? '' : null"
                  aria-keyshortcuts="S"
                  [disabled]="visible().length < 2"
                  (click)="skip()"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                    <path
                      [attr.d]="chevronPath"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.8"
                    />
                  </svg>
                  <span>Skip</span>
                  <kbd class="ui-rvcc__kbd">S</kbd>
                </button>
              </div>
            }
            @if (chipView(); as chipRecord) {
              <div class="ui-rvcc__undo" [attr.data-decision]="chipRecord.result.decision">
                <span class="ui-rvcc__undo-text">
                  @if (chipRecord.result.decision === "approved") {
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                      <path
                        [attr.d]="checkPath"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="1.8"
                      />
                    </svg>
                  } @else {
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                      <path
                        [attr.d]="crossPath"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="1.8"
                      />
                    </svg>
                  }
                  {{ chipRecord.result.decision === "approved" ? "Approved" : "Rejected" }}
                </span>
                <button
                  type="button"
                  class="ui-rvcc__undo-btn"
                  [attr.data-pressed]="pressed() === 'undo' ? '' : null"
                  aria-keyshortcuts="Z"
                  [attr.data-decision]="chipRecord.result.decision"
                  (click)="undo()"
                >
                  Undo
                  <kbd class="ui-rvcc__kbd">Z</kbd>
                </button>
              </div>
            }
          </div>
        </div>
      </div>
      <div class="ui-rvcc__sr" aria-live="polite" aria-atomic="true">{{ spoken() }}</div>
    </div>

    <ng-template #detail let-view="view" let-ghost="ghost">
      <div
        class="ui-rvcc__detail"
        [attr.data-enter]="ghost ? null : enter().kind"
        [attr.data-ghost]="ghost ? '' : null"
        [attr.aria-hidden]="ghost ? 'true' : null"
        [attr.style]="detailStyle(ghost)"
      >
        <div class="ui-rvcc__who">
          <span
            class="ui-rvcc__avatar"
            [attr.data-logo]="view.item.icon ? '' : null"
            aria-hidden="true"
          >
            @if (view.item.icon) {
              <ng-container [ngTemplateOutlet]="view.item.icon" />
            } @else {
              {{ initialsOf(view.item.agent) }}
            }
          </span>
          <div class="ui-rvcc__meta">
            <span class="ui-rvcc__name">
              <span class="ui-rvcc__agent">{{ view.item.agent }}</span>
              @if (view.item.risk !== "low") {
                <span class="ui-rvcc__risk" [attr.data-risk]="view.item.risk">{{
                  riskWords[view.item.risk]
                }}</span>
              }
            </span>
            @if (view.item.model) {
              <span class="ui-rvcc__model">{{ view.item.model }}</span>
            }
          </div>
        </div>
        <div class="ui-rvcc__ask">
          <h3 class="ui-rvcc__title">{{ view.item.title }}</h3>
        </div>
        @if (view.item.reasoning) {
          <p class="ui-rvcc__why"><b>Why</b> {{ view.item.reasoning }}</p>
        }
        <section
          class="ui-rvcc__proposal"
          [attr.aria-label]="'Proposal: ' + view.item.type"
          [attr.data-editing]="view.editing ? '' : null"
        >
          @if (view.fields.length > 0) {
            <dl class="ui-rvcc__fields">
              @for (field of view.fields; track field.label) {
                <div>
                  <dt>{{ field.label }}</dt>
                  <dd>
                    @if (view.editing) {
                      <input
                        uiInput
                        class="ui-rvcc__input"
                        [value]="draftOf(field.label, field.text)"
                        (valueChange)="setField(field.label, $event)"
                      />
                    } @else {
                      @for (part of field.parts; track part.key) {
                        @if (part.span) {
                          <mark
                            class="ui-rvcc__flag"
                            tabindex="0"
                            [attr.data-on]="tip()?.key === part.key ? '' : null"
                            [attr.aria-label]="flagLabelOf(part.span)"
                            [attr.aria-describedby]="tip()?.key === part.key ? tipId : null"
                            [attr.data-flag-key]="part.key"
                            (focus)="markFocus($event, ghost, part.key, part.span)"
                            (blur)="markBlur(ghost)"
                            (mouseenter)="markEnter($event, ghost, part.key, part.span)"
                            (mouseleave)="markBlur(ghost)"
                            >{{ part.text }}</mark
                          >
                        } @else {
                          <ng-container>{{ part.text }}</ng-container>
                        }
                      }
                    }
                  </dd>
                </div>
              }
            </dl>
          }
          @if (view.body; as body) {
            <div class="ui-rvcc__body" [attr.data-format]="body.format">
              @if (body.label) {
                <span class="ui-rvcc__body-label">{{ body.label }}</span>
              }
              @if (view.editing) {
                <div class="ui-rvcc__editor">
                  <div class="ui-rvcc__mirror" aria-hidden="true">
                    {{ body.mirror.head }}
                    @if (body.mirror.ins) {
                      <span class="ui-rvcc__ins">{{ body.mirror.ins }}</span>
                    }
                    {{ body.mirror.tail }}
                  </div>
                  <textarea
                    uiTextarea
                    [value]="draft()"
                    [attr.aria-label]="body.label ?? 'Proposed text'"
                    (valueChange)="draft.set($event)"
                  ></textarea>
                </div>
              } @else {
                <div class="ui-rvcc__text">
                  @for (part of body.parts; track part.key) {
                    @if (part.span) {
                      <mark
                        class="ui-rvcc__flag"
                        tabindex="0"
                        [attr.data-on]="tip()?.key === part.key ? '' : null"
                        [attr.aria-label]="flagLabelOf(part.span)"
                        [attr.aria-describedby]="tip()?.key === part.key ? tipId : null"
                        [attr.data-flag-key]="part.key"
                        (focus)="markFocus($event, ghost, part.key, part.span)"
                        (blur)="markBlur(ghost)"
                        (mouseenter)="markEnter($event, ghost, part.key, part.span)"
                        (mouseleave)="markBlur(ghost)"
                        >{{ part.text }}</mark
                      >
                    } @else {
                      <ng-container>{{ part.text }}</ng-container>
                    }
                  }
                </div>
              }
            </div>
          }
          @if (view.files.length > 0) {
            <div class="ui-rvcc__code">
              @for (file of view.files; track file.path) {
                <div class="ui-rvcc__file">
                  <div class="ui-rvcc__file-head">
                    <span class="ui-rvcc__path" [attr.title]="file.path">@if (file.dir) {<span class="ui-rvcc__dir">{{ file.dir }}</span>}{{ file.name }}</span>
                    <span class="ui-rvcc__count-add">+{{ file.added }}</span>
                    <span class="ui-rvcc__count-del">−{{ file.removed }}</span>
                  </div>
                  @if (file.lines.length > 0) {
                    <div class="ui-rvcc__diff">
                      @for (line of file.lines; track $index) {
                        @if (line.kind === "hunk") {
                          <span class="ui-rvcc__hunk">{{ line.text }}</span>
                        } @else {
                          <span class="ui-rvcc__line" [attr.data-diff]="line.kind"><span class="ui-rvcc__ln">@if (line.kind === "del") {<span class="ui-rvcc__sign">−</span>}@if (line.kind === "add") {<span class="ui-rvcc__sign">+</span>}{{ line.number }}</span><span class="ui-rvcc__src">@for (part of line.parts; track part.key) {@if (part.span) {<mark
                                    class="ui-rvcc__flag"
                                    tabindex="0"
                                    [attr.data-on]="tip()?.key === part.key ? '' : null"
                                    [attr.aria-label]="flagLabelOf(part.span)"
                                    [attr.aria-describedby]="tip()?.key === part.key ? tipId : null"
                                    [attr.data-flag-key]="part.key"
                                    (focus)="markFocus($event, ghost, part.key, part.span)"
                                    (blur)="markBlur(ghost)"
                                    (mouseenter)="markEnter($event, ghost, part.key, part.span)"
                                    (mouseleave)="markBlur(ghost)"
                                    >{{ part.text }}</mark>} @else {@for (token of part.tokens ?? []; track $index) {@if (token.kind) {<span [attr.data-tok]="token.kind">{{ token.text }}</span>} @else {<ng-container>{{ token.text }}</ng-container>}}}}</span></span>
                        }
                      }
                    </div>
                  }
                </div>
              }
            </div>
          }
          @if (view.steps.length > 0) {
            <ol class="ui-rvcc__steps">
              @for (step of view.steps; track step.title + ":" + (step.tool ?? "")) {
                <li class="ui-rvcc__step" [attr.data-flagged]="step.flag ? '' : null">
                  <span class="ui-rvcc__step-n">{{ step.number }}</span>
                  <div class="ui-rvcc__step-main">
                    <span class="ui-rvcc__step-title">{{ step.title }}</span>
                    @if (step.tool || step.icon) {
                      <span class="ui-rvcc__step-tool">
                        @if (step.icon) {
                          <ng-container [ngTemplateOutlet]="step.icon" />
                        }
                        {{ step.tool }}</span
                      >
                    }
                    @if (step.detail) {
                      <div class="ui-rvcc__step-detail">{{ step.detail }}</div>
                    }
                  </div>
                </li>
              }
            </ol>
          }
        </section>
        @if (view.sources.length > 0) {
          <div class="ui-rvcc__foot">
            <ul class="ui-rvcc__sources" aria-label="Sources">
              @for (source of view.sources; track source) {
                <li [attr.title]="source">
                  <span class="ui-rvcc__source">
                    <span class="ui-rvcc__source-icon" aria-hidden="true">
                      <svg
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        style="color: var(--ui-rvcc-strong, var(--ui-rvc-ink, #181717))"
                      >
                        <path [attr.d]="sourcePath" />
                      </svg>
                    </span>
                    <span class="ui-rvcc__source-label">{{ source }}</span>
                  </span>
                </li>
              }
            </ul>
          </div>
        }
      </div>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReviewCenter implements OnInit, AfterViewChecked, ReviewCenterHandle {
  readonly items = input.required<ReviewItem[]>();
  readonly reviewed = input(0);
  readonly total = input<number>();
  readonly sla = input(1_800_000);
  readonly now = input<number>();
  readonly lowConfidence = input(0.7);
  readonly reasons = input<string[]>(DEFAULT_REASONS);
  readonly order = input<ReviewOrder>("risk");
  readonly filter = input<ReviewFilter>();
  readonly defaultFilter = input<ReviewFilter>("all");
  readonly title = input("Review center");
  readonly className = input("");

  readonly onDecide = output<{ item: ReviewItem; result: ReviewResult }>();
  readonly onUndo = output<{ item: ReviewItem; result: ReviewResult }>();
  readonly onSkip = output<ReviewItem>();
  readonly onFilterChange = output<ReviewFilter>();

  protected readonly filters = FILTERS;
  protected readonly riskWords = RISK_WORDS;
  protected readonly markOuter = MARK_OUTER;
  protected readonly markCheck = MARK_CHECK;
  protected readonly checkPath = CHECK_PATH;
  protected readonly editPathTop = EDIT_PATH_TOP;
  protected readonly editPathBottom = EDIT_PATH_BOTTOM;
  protected readonly crossPath = CROSS_PATH;
  protected readonly chevronPath = CHEVRON_PATH;
  protected readonly sourcePath = SOURCE_PATH;
  protected readonly notePathOne = NOTE_PATH_ONE;
  protected readonly notePathTwo = NOTE_PATH_TWO;
  protected readonly tipId = `dz-rvcc-tip-${nextUid++}`;
  protected readonly emptyStyle = cssText({ "--d": "0ms" });
  protected readonly waitWords = waitWords;
  protected readonly formatCount = formatCount;

  protected readonly decided = signal<Record<string, ReviewResult>>({});
  protected readonly skipped = signal<Record<string, true>>({});
  protected readonly leaving = signal<Record<string, true>>({});
  protected readonly current = signal<string | null>(null);
  protected readonly mode = signal<"view" | "edit" | "reason">("view");
  protected readonly draft = signal("");
  protected readonly draftFields = signal<Record<string, string>>({});
  protected readonly last = signal<DecisionRecord | null>(null);
  protected readonly chip = signal<DecisionRecord | null>(null);
  protected readonly ghost = signal<DecisionRecord | null>(null);
  protected readonly enter = signal<{ kind: EnterKind; delay: string }>({
    kind: "first",
    delay: "0ms",
  });
  protected readonly tip = signal<Tip | null>(null);
  protected readonly pressed = signal<string | null>(null);
  protected readonly spoken = signal("");
  protected readonly arrivals = signal<Record<string, { kind: EnterKind; delay: string }>>({});
  private readonly internalFilter = signal<ReviewFilter>("all");
  private readonly clock = useNow(
    () => true,
    () => this.now(),
  );

  protected readonly filterValue = computed(() => this.filter() ?? this.internalFilter());
  protected readonly rootClass = computed(() => cn("ui-rvcc", this.className()));
  protected readonly fillStyle = computed(() => cssText({ width: `${this.percent()}%` }));
  protected readonly openItems = computed(() =>
    this.items().filter((item) => !this.decided()[item.id]),
  );
  protected readonly pending = computed(() =>
    this.items().filter((item) => !this.decided()[item.id] || this.leaving()[item.id]),
  );
  protected readonly visible = computed(() =>
    this.sortItems(this.openItems().filter((item) => this.matches(item))),
  );
  protected readonly rows = computed(() =>
    this.sortItems(this.pending().filter((item) => this.matches(item))),
  );
  protected readonly active = computed(
    () => this.visible().find((item) => item.id === this.current()) ?? this.visible()[0] ?? null,
  );
  protected readonly decidedCount = computed(() => Object.keys(this.decided()).length);
  protected readonly totalCount = computed(
    () => this.total() ?? this.reviewed() + this.items().length,
  );
  protected readonly doneCount = computed(() => this.reviewed() + this.decidedCount());
  protected readonly percent = computed(() => {
    const total = this.totalCount();
    return total > 0 ? Math.min(100, (this.doneCount() / total) * 100) : 0;
  });
  protected readonly oldest = computed(() => {
    let oldestItem: ReviewItem | null = null;
    for (const item of this.openItems()) {
      if (!oldestItem || item.createdAt < oldestItem.createdAt) oldestItem = item;
    }
    return oldestItem;
  });
  protected readonly oldestAge = computed(() => {
    const oldest = this.oldest();
    return oldest ? Math.max(0, this.clock() - oldest.createdAt) : 0;
  });
  protected readonly slaState = computed(() => {
    const age = this.oldestAge();
    const sla = this.sla();
    return age >= sla ? "over" : age >= sla * 0.75 ? "near" : undefined;
  });
  protected readonly counts = computed(() => ({
    all: this.openItems().length,
    high: this.openItems().filter((item) => item.risk === "high").length,
    unsure: this.openItems().filter((item) => item.confidence < this.lowConfidence()).length,
  }));
  protected readonly editable = computed(() =>
    Boolean(this.active() && (this.active()!.body || (this.active()!.fields?.length ?? 0) > 0)),
  );
  protected readonly chipView = computed(() => (this.mode() === "reason" ? null : this.chip()));

  protected readonly activeView = computed<DetailView | null>(() => {
    const item = this.active();
    if (!item) return null;
    return this.viewOf(item, this.mode() === "edit");
  });
  protected readonly ghostView = computed<DetailView | null>(() => {
    const ghost = this.ghost();
    return ghost ? this.viewOf(ghost.item, false) : null;
  });
  protected readonly stops = computed(() => this.activeView()?.stops ?? []);

  private readonly rootRef = viewChild<ElementRef<HTMLElement>>("root");
  private readonly stageRef = viewChild<ElementRef<HTMLElement>>("stage");
  private readonly present = new Set<string>();
  private readonly everSeen = new Set<string>();
  private seeded = false;
  private timers: number[] = [];
  private needsEditorFocus = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      for (const id of this.timers) window.clearTimeout(id);
      this.timers = [];
    });

    effect(() => {
      const items = this.items();
      if (!this.seeded) {
        this.seeded = true;
        for (const item of items) {
          this.present.add(item.id);
          this.everSeen.add(item.id);
        }
        return;
      }
      const known = this.present;
      const fresh = items.filter((item) => !known.has(item.id));
      if (fresh.length === 0) return;
      this.present.clear();
      for (const item of items) this.present.add(item.id);
      const returning = new Set(
        fresh.filter((item) => this.everSeen.has(item.id)).map((item) => item.id),
      );
      for (const item of items) this.everSeen.add(item.id);
      this.arrivals.update((previous) => {
        const next = { ...previous };
        fresh.forEach((item, index) => {
          next[item.id] = {
            kind: returning.has(item.id) ? "in" : "new",
            delay: `${index * 60}ms`,
          };
        });
        return next;
      });
      this.later(() => {
        this.arrivals.update((previous) => {
          const next = { ...previous };
          for (const item of fresh) delete next[item.id];
          return next;
        });
      }, 2600);
    });
  }

  ngOnInit(): void {
    this.current.set(this.items()[0]?.id ?? null);
    this.internalFilter.set(this.defaultFilter());
  }

  ngAfterViewChecked(): void {
    if (!this.needsEditorFocus) return;
    const editor = this.activeDetail()?.querySelector<HTMLTextAreaElement>("textarea");
    if (!editor) return;
    this.needsEditorFocus = false;
    editor.focus();
  }

  private later(fn: () => void, ms: number): void {
    const id = window.setTimeout(fn, ms);
    this.timers.push(id);
  }

  protected matches(item: ReviewItem): boolean {
    const value = this.filterValue();
    if (value === "high") return item.risk === "high";
    if (value === "unsure") return item.confidence < this.lowConfidence();
    return true;
  }

  private sortItems(list: ReviewItem[]): ReviewItem[] {
    const order = this.order();
    if (order === "given") return list;
    return [...list].toSorted((left, right) => {
      if (order === "oldest") return left.createdAt - right.createdAt;
      const risk = RISK_WEIGHT[left.risk] - RISK_WEIGHT[right.risk];
      return risk === 0 ? left.createdAt - right.createdAt : risk;
    });
  }

  protected initialsOf(name: string): string {
    return initials(name);
  }

  protected waitOf(item: ReviewItem): string {
    return waitWords(Math.max(0, this.clock() - item.createdAt));
  }

  protected rowLabelOf(item: ReviewItem): string {
    return rowLabel(item, this.waitOf(item));
  }

  protected waitStateOf(item: ReviewItem): string | undefined {
    const age = Math.max(0, this.clock() - item.createdAt);
    const sla = this.sla();
    return age >= sla ? "over" : age >= sla * 0.75 ? "near" : undefined;
  }

  protected arrivalOf(id: string): { kind: EnterKind; delay: string } | undefined {
    return this.arrivals()[id];
  }

  protected leavingResultOf(id: string): ReviewResult | undefined {
    return this.leaving()[id] ? this.decided()[id] : undefined;
  }

  protected rowStyle(id: string, index: number): string {
    const arrival = this.arrivals()[id];
    return cssText({ "--d": arrival?.delay ?? rowDelay(index) });
  }

  protected flagLabelOf(span: ReviewSpan | undefined): string {
    return span ? flagLabel(span) : "";
  }

  protected tipStyle(tip: Tip): string {
    return cssText({
      left: `${tip.left}px`,
      top: tip.top === undefined ? undefined : `${tip.top}px`,
      bottom: tip.bottom === undefined ? undefined : `${tip.bottom}px`,
      "--x": `${tip.x}px`,
    });
  }

  protected detailStyle(ghost: boolean): string {
    return cssText({ "--d": ghost ? "0ms" : this.enter().delay });
  }

  protected draftOf(label: string, fallback: string): string {
    return this.draftFields()[label] ?? fallback;
  }

  protected setField(label: string, next: string): void {
    this.draftFields.update((previous) => ({ ...previous, [label]: next }));
  }

  private activeDetail(): HTMLElement | null {
    return (
      this.stageRef()?.nativeElement.querySelector<HTMLElement>(
        ".ui-rvcc__detail:not([data-ghost])",
      ) ?? null
    );
  }

  private flagNode(key: string): HTMLElement | undefined {
    const detail = this.activeDetail();
    if (!detail) return undefined;
    for (const node of detail.querySelectorAll<HTMLElement>("[data-flag-key]")) {
      if (node.getAttribute("data-flag-key") === key) return node;
    }
    return undefined;
  }

  private openTip(key: string, span: ReviewSpan, node: HTMLElement): void {
    const detail = this.activeDetail();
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
    this.tip.set({
      key,
      note: span.note ?? "The agent is unsure about this part.",
      source: span.source,
      left,
      x,
      side: above ? "above" : "below",
      top: above ? undefined : rect.bottom - box.top + 6,
      bottom: above ? box.bottom - rect.top + 6 : undefined,
    });
  }

  protected markFocus(
    event: Event,
    ghost: boolean,
    key: string,
    span: ReviewSpan | undefined,
  ): void {
    if (ghost || !span) return;
    const node = event.currentTarget;
    if (node instanceof HTMLElement) this.openTip(key, span, node);
  }

  protected markEnter(
    event: Event,
    ghost: boolean,
    key: string,
    span: ReviewSpan | undefined,
  ): void {
    this.markFocus(event, ghost, key, span);
  }

  protected markBlur(ghost: boolean): void {
    if (!ghost) this.tip.set(null);
  }

  private press(key: string): void {
    this.pressed.set(key);
    this.later(() => {
      if (this.pressed() === key) this.pressed.set(null);
    }, PRESS_MS);
  }

  private resetDraft(item: ReviewItem): void {
    this.draft.set(textOf(item.body));
    this.draftFields.set(
      Object.fromEntries(
        (item.fields ?? NO_FIELDS).map((field) => [field.label, textOf(field.value)]),
      ),
    );
  }

  protected focusRow(id: string): void {
    if (this.current() !== id) this.current.set(id);
  }

  select(id: string, kind: EnterKind = "fade"): void {
    this.current.set(id);
    this.enter.set({ kind, delay: "0ms" });
    this.mode.set("view");
    this.tip.set(null);
  }

  private move(step: number): void {
    const visible = this.visible();
    if (visible.length === 0) return;
    const index = visible.findIndex((item) => item.id === this.active()?.id);
    const nextIndex = Math.min(visible.length - 1, Math.max(0, (index < 0 ? 0 : index) + step));
    const next = visible[nextIndex];
    if (!next) return;
    this.select(next.id, step > 0 ? "down" : "up");
  }

  private finish(item: ReviewItem, result: ReviewResult, verb: string): void {
    const left = Math.max(0, this.openItems().length - 1);
    this.decided.update((previous) => ({ ...previous, [item.id]: result }));
    this.skipped.update((previous) => omit(previous, item.id));
    this.leaving.update((previous) => ({ ...previous, [item.id]: true }));
    this.last.set({ item, result });
    this.chip.set({ item, result });
    this.ghost.set({ item, result });
    this.mode.set("view");
    this.tip.set(null);
    this.draft.set("");
    this.draftFields.set({});
    this.enter.set({ kind: "decide", delay: "0ms" });
    this.spoken.set(`${verb} ${item.title}. ${formatCount(left)} left.`);
    const next = this.visible().find((entry) => entry.id !== item.id);
    this.current.set(next?.id ?? null);
    this.later(() => this.leaving.update((previous) => omit(previous, item.id)), LEAVE_MS);
    this.later(
      () =>
        this.ghost.update((previous) =>
          previous && previous.item.id === item.id && previous.result === result ? null : previous,
        ),
      GHOST_MS,
    );
    this.later(
      () =>
        this.chip.update((previous) =>
          previous && previous.item.id === item.id && previous.result === result ? null : previous,
        ),
      CHIP_MS,
    );
    this.onDecide.emit({ item, result });
  }

  approve(): void {
    const active = this.active();
    if (!active) return;
    this.press("approve");
    if (this.mode() === "edit") {
      const text = this.draft().trim();
      const edited = text.length > 0 && text !== textOf(active.body).trim();
      this.finish(
        active,
        edited ? { decision: "approved", text, fields: active.fields } : { decision: "approved" },
        edited ? "Edited and approved" : "Approved",
      );
      return;
    }
    this.finish(active, { decision: "approved" }, "Approved");
  }

  reject(reason?: string): void {
    const active = this.active();
    if (!active) return;
    this.press("reject");
    if (!reason) {
      this.mode.update((held) => (held === "reason" ? "view" : "reason"));
      return;
    }
    this.finish(active, { decision: "rejected", reason }, "Rejected");
  }

  edit(): void {
    this.startEdit();
  }

  protected startEdit(): void {
    const active = this.active();
    if (!active) return;
    if (!active.body && !(active.fields?.length ?? 0)) return;
    this.resetDraft(active);
    this.mode.set("edit");
    this.enter.set({ kind: "fade", delay: "0ms" });
    this.tip.set(null);
    this.needsEditorFocus = true;
  }

  setDraft(text: string): void {
    this.draft.set(text);
  }

  save(): void {
    const active = this.active();
    if (!active) return;
    if (this.mode() !== "edit") return;
    const original = textOf(active.body);
    const changedFields = (active.fields ?? NO_FIELDS)
      .filter((field) => this.draftFields()[field.label] !== textOf(field.value))
      .map((field) => ({ label: field.label, value: this.draftFields()[field.label] ?? "" }));
    const text = this.draft() !== original ? this.draft() : undefined;
    this.finish(
      active,
      {
        decision: "approved",
        text,
        fields: changedFields.length > 0 ? changedFields : undefined,
      },
      text !== undefined || changedFields.length > 0 ? "Edited and approved" : "Approved",
    );
  }

  cancel(): void {
    this.mode.set("view");
    this.tip.set(null);
    const active = this.active();
    if (active) this.resetDraft(active);
  }

  skip(): void {
    const active = this.active();
    if (!active) return;
    this.press("skip");
    this.skipped.update((previous) => ({ ...previous, [active.id]: true }));
    this.spoken.set(`Skipped ${active.title}.`);
    this.onSkip.emit(active);
    this.mode.set("view");
    this.tip.set(null);
    const next = this.visible().find((item) => item.id !== active.id);
    if (next) this.select(next.id);
  }

  undo(): void {
    const record = this.last();
    if (!record) return;
    const left = this.openItems().length + 1;
    this.decided.update((previous) => omit(previous, record.item.id));
    this.leaving.update((previous) => omit(previous, record.item.id));
    this.ghost.update((previous) =>
      previous && previous.item.id === record.item.id ? null : previous,
    );
    this.chip.set(null);
    this.last.set(null);
    this.mode.set("view");
    this.tip.set(null);
    this.current.set(record.item.id);
    this.enter.set({ kind: "fade", delay: "0ms" });
    this.spoken.set(`Restored ${record.item.title}. ${formatCount(left)} left.`);
    this.onUndo.emit(record);
  }

  next(): void {
    this.move(1);
  }

  previous(): void {
    this.move(-1);
  }

  peek(index: number | null): void {
    if (index === null) {
      this.tip.set(null);
      return;
    }
    const stop = this.stops()[index];
    if (!stop) return;
    const node = this.flagNode(stop.key);
    if (!node) return;
    this.openTip(stop.key, stop.span, node);
  }

  protected chooseFilter(next: ReviewFilter): void {
    if (this.filter() === undefined) this.internalFilter.set(next);
    this.onFilterChange.emit(next);
    this.enter.set({ kind: "fade", delay: "0ms" });
  }

  protected onPointerDown(event: PointerEvent): void {
    const target = event.target;
    const onControl =
      target instanceof Element && target.closest("button, a, input, textarea, mark, select");
    if (!onControl) this.rootRef()?.nativeElement.focus();
  }

  protected onKeyDown(event: KeyboardEvent): void {
    const key = event.key;
    const command = event.metaKey || event.ctrlKey;
    if (command && key.toLowerCase() === "z") {
      event.preventDefault();
      this.undo();
      return;
    }
    if (command && key === "Enter" && this.mode() === "edit") {
      event.preventDefault();
      this.save();
      return;
    }
    if (key === "Escape") {
      if (this.mode() !== "view") {
        event.preventDefault();
        event.stopPropagation();
        this.cancel();
        return;
      }
      if (this.tip()) this.tip.set(null);
      return;
    }
    if (command || event.altKey) return;
    const target = event.target;
    if (target instanceof Element && target.closest("textarea, input")) return;
    if (this.mode() === "reason") {
      if (/^[1-9]$/.test(key)) {
        const reason = this.reasons()[Number(key) - 1];
        if (reason) {
          event.preventDefault();
          this.reject(reason);
        }
      }
      return;
    }
    if (this.mode() === "edit") return;
    switch (key.toLowerCase()) {
      case "a":
        event.preventDefault();
        this.approve();
        return;
      case "e":
        event.preventDefault();
        this.startEdit();
        return;
      case "r":
        event.preventDefault();
        this.reject();
        return;
      case "s":
        event.preventDefault();
        this.skip();
        return;
      case "j":
      case "arrowdown":
        event.preventDefault();
        this.move(1);
        return;
      case "k":
      case "arrowup":
        event.preventDefault();
        this.move(-1);
        return;
      case "f":
        event.preventDefault();
        this.nextFlag();
        return;
      case "z":
        event.preventDefault();
        this.undo();
        return;
      default:
        return;
    }
  }

  private nextFlag(): void {
    const stops = this.stops();
    if (stops.length === 0) return;
    const index = stops.findIndex((stop) => stop.key === this.tip()?.key);
    const next = stops[(index + 1) % stops.length]!;
    const node = this.flagNode(next.key);
    if (!node) return;
    this.openTip(next.key, next.span, node);
    node.focus();
  }

  private viewOf(item: ReviewItem, editing: boolean): DetailView {
    const stops: Array<{ key: string; span: ReviewSpan }> = [];
    const fields = (item.fields ?? NO_FIELDS).map((field) => {
      const parts = buildParts(field.value, `field-${field.label}`);
      for (const part of parts) {
        if (part.span) stops.push({ key: part.key, span: part.span });
      }
      return { label: field.label, text: textOf(field.value), parts };
    });
    const bodyParts = buildParts(item.body, "body");
    for (const part of bodyParts) {
      if (part.span) stops.push({ key: part.key, span: part.span });
    }
    const body =
      item.body === undefined
        ? undefined
        : {
            label: item.bodyLabel,
            format: item.format ?? "text",
            text: textOf(item.body),
            parts: bodyParts,
            mirror: insertion(textOf(item.body), this.draft()),
          };
    const files = (item.files ?? NO_FILES).map((file, fileIndex) => {
      const flags = file.flags ?? [];
      const lines = parseDiff(file).map((line, lineIndex) => {
        if (line.kind === "hunk") {
          return {
            ...line,
            parts: [{ key: `${item.id}-${fileIndex}-${lineIndex}`, text: line.text }],
          };
        }
        const hits = lineFlagHits(line.text, flags);
        if (hits.length === 0) {
          return {
            ...line,
            parts: [{ key: `plain-${lineIndex}`, tokens: tokenize(line.text), text: line.text }],
          };
        }
        const parts: PartView[] = [];
        let cursor = 0;
        hits.forEach((hit) => {
          if (hit.at > cursor) {
            parts.push({
              key: `pre-${hit.index}`,
              tokens: tokenize(line.text.slice(cursor, hit.at)),
              text: line.text.slice(cursor, hit.at),
            });
          }
          const key = `${item.id}-${fileIndex}-${lineIndex}-${hit.index}`;
          parts.push({ key, text: hit.span.text, span: hit.span });
          stops.push({ key, span: hit.span });
          cursor = hit.at + hit.span.text.length;
        });
        if (cursor < line.text.length) {
          parts.push({
            key: "post",
            tokens: tokenize(line.text.slice(cursor)),
            text: line.text.slice(cursor),
          });
        }
        return { ...line, parts };
      });
      const added = file.added ?? lines.filter((line) => line.kind === "add").length;
      const removed = file.removed ?? lines.filter((line) => line.kind === "del").length;
      const slash = file.path.lastIndexOf("/");
      return {
        path: file.path,
        dir: slash === -1 ? "" : file.path.slice(0, slash + 1),
        name: slash === -1 ? file.path : file.path.slice(slash + 1),
        added,
        removed,
        lines,
      };
    });
    const steps = (item.steps ?? NO_STEPS).map((step, index) => ({
      title: step.title,
      tool: step.tool,
      icon: step.icon,
      detail: step.detail,
      flag: Boolean(step.flag),
      number: index + 1,
    }));
    return {
      item,
      editing,
      fields,
      body,
      files,
      steps,
      sources: item.sources ?? NO_SOURCES,
      stops,
    };
  }
}
