import { NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  TemplateRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from "@angular/core";
import { Button as UiButton } from "@ui-sdk/angular/button";
import { MenuContent, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "@ui-sdk/angular/menu";
import { DropdownMenu } from "@danzatsu/agent-ui-angular/dropdown-menu";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import { useNow } from "../lib/now";
import { useChange } from "../lib/use-change";
import "@danzatsu/agent-ui-core/css/commit-trail/commit-trail.css";

export interface TrackAuthor {
  name: string;
  agent?: boolean;
  color?: string;
  avatar?: TemplateRef<unknown>;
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

let nextId = 0;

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

interface RefTip {
  name: string;
  file: boolean;
  top: number;
  left: number;
  below: boolean;
}

interface MessagePart {
  text?: string;
  name?: string;
  file?: boolean;
}

interface SubView {
  isOpen: boolean;
  detailsId: string;
  timeRel: string;
  kind: { label: string; css: string } | null;
  message: string;
  authorLabel: string;
}

interface RowView {
  kind: { label: string; css: string } | null;
  timeRel: string;
  isOpen: boolean;
  branchCommits: TrackCommit[];
  hasBranch: boolean;
  branchOpen: boolean;
  detailsId: string;
  message: string;
  authorLabel: string;
  dataIn: string | null;
  dataOut: string | null;
  entering: boolean;
  expanded: boolean;
}

@Component({
  selector: "dz-commit-trail",
  imports: [
    UiButton,
    DropdownMenu,
    MenuTrigger,
    MenuContent,
    MenuRadioGroup,
    MenuRadioItem,
    NgTemplateOutlet,
  ],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      [attr.class]="rootClass()"
      [attr.data-open]="openId() !== null ? '' : null"
      [attr.style]="rootStyle()"
    >
      <div class="ui-cmtc__head">
        <span class="ui-cmtc__switch">
          @if (branches().length > 1) {
            <dz-dropdown-menu [open]="menuOpen()" (onOpenChange)="menuOpen.set($event)">
              <button
                uiMenuTrigger
                type="button"
                class="ui-cmtc__branch"
                [attr.aria-label]="words().switchBranch + ': ' + currentBranch()"
              >
                <span class="ui-cmtc__branch-name" dir="auto">{{ currentBranch() }}</span>
                <span class="ui-cmtc__chev">
                  <ng-container *ngTemplateOutlet="caret" />
                </span>
              </button>
              <div
                *uiMenuContent="menuProps"
                class="ui-cmtc__menu"
                [attr.aria-label]="words().switchBranch"
              >
                <div
                  uiMenuRadioGroup
                  [value]="currentBranch()"
                  (valueChange)="onBranchValue($event)"
                >
                  @for (name of branches(); track name) {
                    <button
                      uiMenuRadioItem
                      [value]="name"
                      [closeOnSelect]="true"
                      type="button"
                      class="ui-cmtc__option"
                    >
                      <span class="ui-cmtc__option-name" dir="auto" [attr.title]="name">
                        {{ name }}
                      </span>
                      @if (name === currentBranch()) {
                        <span class="ui-cmtc__option-tick">
                          <svg
                            viewBox="0 0 24 24"
                            width="12"
                            height="12"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="1.8"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M5 12.5L9.5 17L19 7" />
                          </svg>
                        </span>
                      }
                    </button>
                  }
                </div>
              </div>
            </dz-dropdown-menu>
          } @else {
            <span class="ui-cmtc__branch" data-static="">
              <span class="ui-cmtc__branch-name" dir="auto">
                {{ currentBranch() || words().title }}
              </span>
            </span>
          }
        </span>
        <span class="ui-cmtc__count" dir="auto">{{ words().commits(total()) }}</span>
      </div>

      @if (items().length === 0) {
        <p class="ui-cmtc__empty">{{ words().empty }}</p>
      }
      <div class="ui-cmtc__scroll" [attr.hidden]="items().length === 0 ? '' : null">
        <ol
          class="ui-cmtc__list"
          [attr.aria-label]="
            currentBranch() ? words().title + ' – ' + currentBranch() : words().title
          "
          [attr.data-more]="hasMore() ? 'true' : null"
          (keydown)="onListKeyDown($event)"
        >
          @for (commit of items(); track commit.id; let index = $index) {
            @let view = rowView(commit, index);
            @if (commit.pending) {
              <li
                class="ui-cmtc__item"
                data-pending=""
                [attr.data-in]="view.dataIn"
                [attr.data-out]="view.dataOut"
                [attr.data-enter]="view.entering ? '' : null"
                [attr.style]="itemStyle(index)"
              >
                @if (sparkRows() >= 1) {
                  <svg
                    class="ui-cmtc__spark"
                    [attr.viewBox]="'0 0 28 ' + sparkSpan()"
                    width="28"
                    [attr.height]="sparkSpan()"
                    aria-hidden="true"
                    [attr.style]="sparkStyle()"
                  >
                    @for (slice of sparkSlices(); track slice.k) {
                      <path
                        [attr.d]="'M9 ' + sparkSpan() + ' V0'"
                        class="ui-cmtc__slice"
                        [attr.style]="slice.style"
                      ></path>
                    }
                  </svg>
                }
                <div
                  class="ui-cmtc__row"
                  role="group"
                  [attr.aria-label]="pendingLabel(commit, view.message)"
                  [attr.title]="view.authorLabel"
                >
                  <span class="ui-cmtc__marker" data-kind="running" aria-hidden="true">
                    <svg viewBox="0 0 16 16" width="16" height="16">
                      <circle class="ui-cmtc__track" cx="8" cy="8" r="6.25"></circle>
                      <circle class="ui-cmtc__arc" cx="8" cy="8" r="6.25"></circle>
                    </svg>
                  </span>
                  <span
                    class="ui-cmtc__msg"
                    [attr.title]="view.message || words().untitled"
                    [attr.data-untitled]="view.message ? null : ''"
                  >
                    <bdi>
                      @if (view.message) {
                        <ng-container
                          *ngTemplateOutlet="messageTpl; context: { $implicit: commit.message }"
                        />
                      } @else {
                        {{ words().committing }}
                      }
                    </bdi>
                  </span>
                  <span class="ui-cmtc__sr"> – {{ view.authorLabel }}</span>
                  <span class="ui-cmtc__time">
                    <span class="ui-cmtc__status">{{ words().committing }}</span>
                  </span>
                </div>
              </li>
            } @else {
              <li
                class="ui-cmtc__item"
                [attr.data-in]="view.dataIn"
                [attr.data-out]="view.dataOut"
                [attr.data-open]="view.isOpen ? '' : null"
                [attr.data-expanded]="view.hasBranch && view.branchOpen ? 'true' : null"
                [attr.data-enter]="view.entering ? '' : null"
                [attr.style]="itemStyle(index)"
              >
                <button
                  uiButton
                  type="button"
                  class="ui-cmtc__row"
                  data-cmtc-row=""
                  [attr.title]="view.authorLabel"
                  [attr.aria-expanded]="view.hasBranch ? view.branchOpen : view.isOpen"
                  [attr.aria-controls]="view.detailsId"
                  (action)="toggle(commit)"
                >
                  <span class="ui-cmtc__marker" data-kind="done" aria-hidden="true">
                    <svg viewBox="0 0 16 16" width="16" height="16">
                      <path d="M5 8.3L7 10.2L11 6" pathLength="1" />
                    </svg>
                  </span>
                  <span
                    class="ui-cmtc__msg"
                    [attr.title]="view.message || null"
                    [attr.data-untitled]="view.message ? null : ''"
                  >
                    <bdi>
                      @if (view.message) {
                        <ng-container
                          *ngTemplateOutlet="messageTpl; context: { $implicit: commit.message }"
                        />
                      } @else {
                        {{ words().untitled }}
                      }
                    </bdi>
                  </span>
                  <span class="ui-cmtc__sr">– {{ view.authorLabel }}</span>
                  @if (commit.tag) {
                    <span class="ui-cmtc__tag" [attr.title]="commit.tag">{{ commit.tag }}</span>
                  }
                  @if (view.hasBranch) {
                    <span class="ui-cmtc__fold" aria-hidden="true">
                      <ng-container *ngTemplateOutlet="caret" />
                    </span>
                    <span class="ui-cmtc__sr"
                      >, {{ words().commits(view.branchCommits.length) }}</span
                    >
                  }
                  @if (view.kind) {
                    <span
                      class="ui-cmtc__kind"
                      [attr.title]="view.kind.label"
                      [attr.style]="kindStyle(view.kind.css)"
                    >
                      <bdi>{{ view.kind.label }}</bdi>
                    </span>
                  }
                  <span class="ui-cmtc__time">
                    <bdi>{{ view.timeRel }}</bdi>
                  </span>
                </button>
                @if (view.hasBranch) {
                  <span class="ui-cmtc__wire" aria-hidden="true">
                    <svg class="ui-cmtc__bend" viewBox="0 0 28 14" width="28" height="14">
                      <path d="M9 0 C9 8 21 6 21 14" />
                    </svg>
                    <span class="ui-cmtc__spine"></span>
                    <svg
                      class="ui-cmtc__bend ui-cmtc__bend--in"
                      viewBox="0 0 28 14"
                      width="28"
                      height="14"
                    >
                      <path d="M21 0 C21 8 9 6 9 14" />
                    </svg>
                  </span>
                  <div
                    class="ui-cmtc__subs"
                    [attr.id]="view.detailsId"
                    [attr.data-open]="view.branchOpen ? 'true' : null"
                    [attr.inert]="view.branchOpen ? null : ''"
                  >
                    <ul
                      class="ui-cmtc__sublist"
                      [attr.aria-label]="view.message || words().commits(view.branchCommits.length)"
                    >
                      @for (sub of view.branchCommits; track sub.id; let subIndex = $index) {
                        @let child = subView(sub, index, subIndex);
                        <li class="ui-cmtc__sub" [attr.data-open]="child.isOpen ? '' : null">
                          <button
                            uiButton
                            type="button"
                            class="ui-cmtc__subrow"
                            data-cmtc-row=""
                            [attr.title]="child.authorLabel"
                            [attr.aria-expanded]="child.isOpen"
                            [attr.aria-controls]="child.detailsId"
                            (action)="toggle(sub)"
                          >
                            <span class="ui-cmtc__dot" aria-hidden="true"></span>
                            <span
                              class="ui-cmtc__submsg"
                              [attr.title]="child.message || null"
                              [attr.data-untitled]="child.message ? null : ''"
                            >
                              <bdi>
                                @if (child.message) {
                                  <ng-container
                                    *ngTemplateOutlet="
                                      messageTpl;
                                      context: { $implicit: sub.message }
                                    "
                                  />
                                } @else {
                                  {{ words().untitled }}
                                }
                              </bdi>
                            </span>
                            <span class="ui-cmtc__sr">– {{ child.authorLabel }}</span>
                            @if (child.kind) {
                              <span
                                class="ui-cmtc__kind"
                                [attr.title]="child.kind.label"
                                [attr.style]="kindStyle(child.kind.css)"
                              >
                                <bdi>{{ child.kind.label }}</bdi>
                              </span>
                            }
                            <span class="ui-cmtc__detail">
                              <bdi>{{ child.timeRel }}</bdi>
                            </span>
                          </button>
                          <div
                            class="ui-cmtc__details"
                            [attr.id]="child.detailsId"
                            data-nested="true"
                            [attr.data-open]="child.isOpen ? '' : null"
                            [attr.inert]="child.isOpen ? null : ''"
                          >
                            <div class="ui-cmtc__details-in">
                              <ng-container
                                *ngTemplateOutlet="infoTpl; context: { $implicit: sub }"
                              />
                            </div>
                          </div>
                        </li>
                      }
                    </ul>
                  </div>
                } @else {
                  <div
                    class="ui-cmtc__details"
                    [attr.id]="view.detailsId"
                    [attr.data-open]="view.isOpen ? '' : null"
                    [attr.inert]="view.isOpen ? null : ''"
                  >
                    <div class="ui-cmtc__details-in">
                      <ng-container *ngTemplateOutlet="infoTpl; context: { $implicit: commit }" />
                    </div>
                  </div>
                }
              </li>
            }
          }
        </ol>
      </div>

      @if (tip(); as ref) {
        <div
          #tip
          class="ui-cmtc__card-tip"
          role="tooltip"
          popover="manual"
          [attr.data-below]="ref.below ? '' : null"
          [attr.style]="tipStyle(ref)"
        >
          <span class="ui-cmtc__tip-icon">
            <ng-container *ngTemplateOutlet="refIcon; context: { $implicit: ref.file }" />
          </span>
          <span class="ui-cmtc__tip-name">{{ ref.name }}</span>
          <span class="ui-cmtc__tip-detail">
            {{ refs()[ref.name] ?? (ref.file ? words().file : words().branch) }}
          </span>
        </div>
      }

      <span class="ui-cmtc__sr" role="status" aria-live="polite">{{ landed() }}</span>
    </div>

    <ng-template #caret>
      <svg
        viewBox="0 0 24 24"
        width="12"
        height="12"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9" />
      </svg>
    </ng-template>

    <ng-template #refIcon let-file>
      <svg
        viewBox="0 0 24 24"
        width="11"
        height="11"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        @if (file) {
          <path d="M8 7L16 7" />
          <path d="M8 11L12 11" />
          <path
            d="M13 21.5V21C13 18.1716 13 16.7574 13.8787 15.8787C14.7574 15 16.1716 15 19 15H19.5M20 13.3431V10C20 6.22876 20 4.34315 18.8284 3.17157C17.6569 2 15.7712 2 12 2C8.22877 2 6.34315 2 5.17157 3.17157C4 4.34314 4 6.22876 4 10L4 14.5442C4 17.7892 4 19.4117 4.88607 20.5107C5.06508 20.7327 5.26731 20.9349 5.48933 21.1139C6.58831 22 8.21082 22 11.4558 22C12.1614 22 12.5141 22 12.8372 21.886C12.9044 21.8623 12.9702 21.835 13.0345 21.8043C13.3436 21.6564 13.593 21.407 14.0919 20.9081L18.8284 16.1716C19.4065 15.5935 19.6955 15.3045 19.8478 14.9369C20 14.5694 20 14.1606 20 13.3431Z"
          />
        } @else {
          <path
            d="M7 19H13C15.8284 19 17.2426 19 18.1213 18.1213C19 17.2426 19 15.8284 19 13V10M19 10C19.7002 10 21.0085 11.9943 21.5 12.5M19 10C18.2998 10 16.9915 11.9943 16.5 12.5"
          />
          <path d="M5 7L5 17" />
          <path d="M7 5a2 2 0 1 1-4 0a2 2 0 1 1 4 0" />
          <path d="M21 5a2 2 0 1 1-4 0a2 2 0 1 1 4 0" />
          <path d="M7 19a2 2 0 1 1-4 0a2 2 0 1 1 4 0" />
        }
      </svg>
    </ng-template>

    <ng-template #person let-author>
      <span class="ui-cmtc__name" [attr.style]="author.color ? markStyle(author.color) : null">
        @if (author.agent) {
          <span class="ui-cmtc__mark" aria-hidden="true">
            @for (on of markCells(author.name); track $index) {
              <i [attr.data-on]="on ? '' : null"></i>
            }
          </span>
        } @else if (author.avatar) {
          <span class="ui-cmtc__icon" aria-hidden="true">
            <ng-container *ngTemplateOutlet="author.avatar" />
          </span>
        }
        {{ author.name }}
      </span>
    </ng-template>

    <ng-template #messageTpl let-message>
      @for (part of messageParts(message); track $index) {
        @if (part.name !== undefined) {
          <span
            class="ui-cmtc__ref"
            (pointerenter)="refEnter($event, part.name, part.file === true)"
            (pointerleave)="hideTip()"
          >
            <ng-container *ngTemplateOutlet="refIcon; context: { $implicit: part.file === true }" />
            <span class="ui-cmtc__ref-name">{{ part.name }}</span>
          </span>
        } @else {
          {{ part.text }}
        }
      }
    </ng-template>

    <ng-template #infoTpl let-commit>
      @let info = infoOf(commit);
      <div class="ui-cmtc__info">
        <p class="ui-cmtc__line">
          <span class="ui-cmtc__by" dir="auto">
            <ng-container *ngTemplateOutlet="person; context: { $implicit: commit.author }" />
            @if (commit.coAuthor) {
              <span class="ui-cmtc__with">{{ words().with }}</span>
              <ng-container *ngTemplateOutlet="person; context: { $implicit: commit.coAuthor }" />
            }
          </span>
          <span class="ui-cmtc__sep" aria-hidden="true">·</span>
          @if (info.time.full) {
            <span class="ui-cmtc__date" dir="auto">{{ info.time.full }}</span>
          }
        </p>
        <p class="ui-cmtc__line">
          <code class="ui-cmtc__hash" [attr.title]="commit.id">{{ commit.id.slice(0, 7) }}</code>
          <button
            uiButton
            type="button"
            class="ui-cmtc__copy"
            [attr.aria-label]="info.copied ? words().copied : words().copy"
            [attr.title]="info.copied ? words().copied : words().copy"
            [attr.data-done]="info.copied ? '' : null"
            (action)="copyHash(commit.id)"
          >
            <svg
              viewBox="0 0 24 24"
              width="13"
              height="13"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path
                d="M7.5 14.5C7.5 11.2002 7.5 9.55025 8.52513 8.52513C9.55025 7.5 11.2002 7.5 14.5 7.5C17.7998 7.5 19.4497 7.5 20.4749 8.52513C21.5 9.55025 21.5 11.2002 21.5 14.5C21.5 17.7998 21.5 19.4497 20.4749 20.4749C19.4497 21.5 17.7998 21.5 14.5 21.5C11.2002 21.5 9.55025 21.5 8.52513 20.4749C7.5 19.4497 7.5 17.7998 7.5 14.5Z"
              />
              <path
                d="M7.5 16.5C6.10355 16.5 5.40533 16.5 4.84402 16.3036C3.83866 15.9518 3.0482 15.1613 2.69641 14.156C2.5 13.5947 2.5 12.8964 2.5 11.5V9.5C2.5 6.20017 2.5 4.55025 3.52513 3.52513C4.55025 2.5 6.20017 2.5 9.5 2.5H11.5C12.8964 2.5 13.5947 2.5 14.156 2.69641C15.1613 3.0482 15.9518 3.83866 16.3036 4.84402C16.5 5.40533 16.5 6.10355 16.5 7.5"
              />
            </svg>
          </button>
          @if (info.files !== null) {
            <span class="ui-cmtc__sep" aria-hidden="true">·</span>
            <span>{{ words().files(info.files) }}</span>
          }
          @if (info.added !== null || info.removed !== null) {
            <span class="ui-cmtc__diff" dir="ltr">
              @if (info.added !== null) {
                <span class="ui-cmtc__add">+{{ info.added }}</span>
              }
              @if (info.removed !== null) {
                <span class="ui-cmtc__del">−{{ info.removed }}</span>
              }
            </span>
          }
        </p>
        @if (info.body) {
          <p class="ui-cmtc__body" dir="auto">{{ info.body }}</p>
        }
      </div>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommitTrail {
  readonly commits = input.required<TrackCommit[]>();
  readonly refs = input<Record<string, string>>({});
  readonly kinds = input<Record<string, { label?: string; color?: string }>>({});
  readonly branches = input<string[]>(NO_BRANCHES);
  readonly branch = input<string>();
  readonly defaultBranch = input<string>();
  readonly open = input<string | null>();
  readonly defaultOpen = input<string | null>(null);
  readonly expanded = input<string[]>();
  readonly defaultExpanded = input<string[]>(NO_EXPANDED);
  readonly hasMore = input(false);
  readonly maxHeight = input<number>();
  readonly locale = input("en-US");
  readonly labels = input<Partial<CommitTrailLabels>>({});
  readonly className = input("");

  readonly onBranchChange = output<string>();
  readonly onOpenChange = output<string | null>();
  readonly onExpandedChange = output<string[]>();

  protected readonly menuProps = {};

  private readonly uid = nextId++;
  private readonly destroyRef = inject(DestroyRef);
  private readonly tipEl = viewChild<ElementRef<HTMLElement>>("tip");

  protected readonly words = computed<CommitTrailLabels>(() => ({
    ...DEFAULT_LABELS,
    ...this.labels(),
  }));

  private readonly branchState = useChange<string>(
    this.branch,
    () => this.defaultBranch() ?? this.branches()[0] ?? "",
    (next) => this.onBranchChange.emit(next),
  );
  private readonly openStateChange = useChange<string | null>(
    this.open,
    () => this.defaultOpen() ?? null,
    (next) => this.onOpenChange.emit(next),
  );
  private readonly expandedChange = useChange<string[]>(
    this.expanded,
    () => this.defaultExpanded(),
    (next) => this.onExpandedChange.emit(next),
  );

  protected readonly menuOpen = signal(false);
  protected readonly copied = signal<string | null>(null);
  protected readonly tip = signal<RefTip | null>(null);
  protected readonly landed = signal("");
  protected readonly entered = signal<string[]>([]);
  protected readonly touch = signal(false);

  private readonly clock = useNow(
    () => true,
    () => undefined,
  );

  private seenIds: Set<string> | null = null;
  private seenBranch = "";
  private seenPending: string[] | null = null;

  private tipTimer: number | null = null;
  private copyTimer: number | null = null;

  protected readonly items = computed(() => normalizeCommits(this.commits()));

  protected readonly currentBranch = this.branchState.value;
  protected readonly openId = this.openStateChange.value;
  protected readonly openBranches = this.expandedChange.value;

  protected readonly total = computed(() =>
    this.items().reduce(
      (sum, commit) =>
        sum +
        (commit.pending ? 0 : 1) +
        (commit.commits?.filter((sub) => !sub.pending).length ?? 0),
      0,
    ),
  );

  protected readonly pendingIds = computed(() =>
    this.items()
      .filter((commit) => commit.pending)
      .map((commit) => commit.id),
  );

  protected readonly pendingAt = computed(() => this.items().findIndex((item) => item.pending));

  protected readonly sparkRows = computed(() =>
    this.pendingAt() >= 0
      ? rowsAfter(this.items(), this.pendingAt(), this.openBranches(), this.openId())
      : 0,
  );

  constructor() {
    effect((onCleanup) => {
      const ids = this.items().map((commit) => commit.id);
      const branch = this.currentBranch();
      const previous = this.seenBranch === branch ? this.seenIds : null;
      const added = previous ? ids.filter((id) => !previous.has(id)) : [];
      this.seenIds = new Set(ids);
      this.seenBranch = branch;
      if (added.length === 0) return;
      this.entered.set(added);
      const timer = window.setTimeout(() => this.entered.set([]), 1_500);
      onCleanup(() => window.clearTimeout(timer));
    });

    effect(() => {
      const ids = this.pendingIds();
      const items = this.items();
      if (this.seenPending === null) {
        this.seenPending = ids;
        return;
      }
      const still = new Set(ids);
      const landedIds = this.seenPending.filter((id) => !still.has(id));
      this.seenPending = ids;
      if (landedIds.length === 0) return;
      const commit = items.find((item) => item.id === landedIds[0]);
      if (commit) {
        this.landed.set(this.words().landed(commit.author.name, plain(commit.message)));
      }
    });

    effect((onCleanup) => {
      if (typeof window === "undefined" || !window.matchMedia) return;
      const query = window.matchMedia("(hover: none) and (pointer: coarse)");
      const update = () => this.touch.set(query.matches);
      update();
      query.addEventListener?.("change", update);
      onCleanup(() => query.removeEventListener?.("change", update));
    });

    effect((onCleanup) => {
      const el = this.tipEl()?.nativeElement;
      if (!this.tip() || !el || typeof el.showPopover !== "function") return;
      try {
        el.showPopover();
      } catch {
        /* the top layer is a nicety, not a requirement */
      }
      onCleanup(() => {
        if (typeof el.hidePopover === "function") {
          try {
            el.hidePopover();
          } catch {
            /* already closed */
          }
        }
      });
    });

    this.destroyRef.onDestroy(() => {
      if (this.tipTimer !== null) window.clearTimeout(this.tipTimer);
      if (this.copyTimer !== null) window.clearTimeout(this.copyTimer);
    });
  }

  protected rootClass(): string {
    return cn("ui-cmtc", this.className());
  }

  protected rootStyle(): string | undefined {
    const max = this.maxHeight();
    return max === undefined ? undefined : cssText({ "--ui-cmtc-max": `${max}px` });
  }

  protected itemStyle(index: number): string {
    return cssText({ "--ui-cmtc-i": Math.min(index, 12) });
  }

  protected markStyle(color: string): string {
    return cssText({ "--ui-cmtc-mark": color });
  }

  protected markCells(name: string): number[] {
    return markBits(name);
  }

  protected kindStyle(css: string): string {
    return cssText({ "--ui-cmtc-k": css });
  }

  protected kindOf(kind?: string): { label: string; css: string } | null {
    if (!kind) return null;
    const key = kind.trim().toLowerCase();
    const custom = this.kinds()[key];
    const label = custom?.label ?? KIND_LABELS[key] ?? kind;
    const css =
      custom?.color ?? (KIND_VARS.has(key) ? `var(--ui-cmtc-kind-${key})` : "var(--ui-cmtc-muted)");
    return { label, css };
  }

  protected authorLabel(commit: TrackCommit): string {
    return commit.coAuthor
      ? `${commit.author.name} ${this.words().with} ${commit.coAuthor.name}`
      : commit.author.name;
  }

  protected timeLabel(commit: TrackCommit): { rel: string; full: string | null } {
    const stamp = stampOf(commit.time);
    if (stamp === null) {
      return { rel: typeof commit.time === "string" ? commit.time : "", full: null };
    }
    return {
      rel: ago(this.clock() - stamp, this.words().now),
      full: fullDate(stamp, this.locale()),
    };
  }

  protected messageParts(message: string): MessagePart[] {
    const parts = message.split(/(`[^`]+`)/);
    return parts.map((part) => {
      if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
        const name = part.slice(1, -1);
        return { name, file: isFile(name) };
      }
      return { text: part };
    });
  }

  protected infoOf(commit: TrackCommit) {
    const time = this.timeLabel(commit);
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
    return { time, files, added, removed, body, copied: this.copied() === commit.id };
  }

  protected rowView(commit: TrackCommit, index: number): RowView {
    const openBranches = this.openBranches();
    const openId = this.openId();
    const branchCommits = commit.commits ?? [];
    const hasBranch = branchCommits.length > 0;
    const previous = index > 0 ? this.items()[index - 1] : undefined;
    const next = this.items()[index + 1];
    const pendingAt = this.pendingAt();
    const sparkRows = this.sparkRows();
    const inSpark = (at: number) => pendingAt >= 0 && at >= pendingAt && at < pendingAt + sparkRows;
    const message = plain(commit.message);
    return {
      kind: this.kindOf(commit.kind),
      timeRel: this.timeLabel(commit).rel,
      isOpen: openId === commit.id,
      branchCommits,
      hasBranch,
      branchOpen: openBranches.includes(commit.id),
      detailsId: `${this.uid}-${index}`,
      message,
      authorLabel: this.authorLabel(commit),
      dataIn: previous
        ? previous.pending || commit.pending || inSpark(index - 1)
          ? "off"
          : "on"
        : null,
      dataOut:
        !next && !this.hasMore()
          ? null
          : commit.pending || next?.pending || inSpark(index)
            ? "off"
            : "on",
      entering: this.entered().includes(commit.id),
      expanded: hasBranch && openBranches.includes(commit.id),
    };
  }

  protected subView(sub: TrackCommit, parentIndex: number, subIndex: number): SubView {
    return {
      isOpen: this.openId() === sub.id,
      detailsId: `${this.uid}-${parentIndex}-${subIndex}`,
      timeRel: this.timeLabel(sub).rel,
      kind: this.kindOf(sub.kind),
      message: plain(sub.message),
      authorLabel: this.authorLabel(sub),
    };
  }

  protected pendingLabel(commit: TrackCommit, message: string): string {
    return `${commit.author.name || "—"}: ${this.words().committing} – ${message}`;
  }

  protected sparkSpan(): number {
    return this.sparkRows() * (this.touch() ? 40 : 32) - 8;
  }

  protected sparkStyle(): string {
    return cssText({ "--len": this.sparkSpan(), "--tail": 28 });
  }

  protected sparkSlices(): { k: number; style: string }[] {
    const span = this.sparkSpan();
    return Array.from({ length: 14 }, (_, slice) => ({
      k: (14 - slice) * 2,
      style: cssText({
        "--k": (14 - slice) * 2,
        opacity: (slice + 1) / 14,
        strokeDasharray: "2 9999",
      }),
    }));
  }

  protected toggleBranch(commit: TrackCommit): void {
    const open = this.openBranches();
    this.expandedChange.set(
      open.includes(commit.id) ? open.filter((id) => id !== commit.id) : [...open, commit.id],
    );
  }

  protected toggle(commit: TrackCommit): void {
    if ((commit.commits?.length ?? 0) > 0) {
      this.toggleBranch(commit);
      return;
    }
    this.openStateChange.set(this.openId() === commit.id ? null : commit.id);
  }

  protected async copyHash(id: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(id);
      this.copied.set(id);
      if (this.copyTimer !== null) window.clearTimeout(this.copyTimer);
      this.copyTimer = window.setTimeout(() => this.copied.set(null), 1600);
    } catch {
      this.copied.set(null);
    }
  }

  protected onBranchValue(event: unknown): void {
    const value = typeof event === "string" ? event : (event as { value?: string } | null)?.value;
    if (typeof value === "string") this.branchState.set(value);
  }

  protected refEnter(event: PointerEvent, name: string, file: boolean): void {
    if (event.pointerType !== "mouse") return;
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    if (this.tipTimer !== null) window.clearTimeout(this.tipTimer);
    this.tipTimer = window.setTimeout(() => {
      const below = rect.top < 34;
      this.tip.set({
        name,
        file,
        below,
        top: below ? rect.bottom + 6 : rect.top - 30,
        left: Math.max(8, rect.left),
      });
    }, 400);
  }

  protected hideTip(): void {
    if (this.tipTimer !== null) {
      window.clearTimeout(this.tipTimer);
      this.tipTimer = null;
    }
    this.tip.set(null);
  }

  protected tipStyle(ref: RefTip): string {
    return cssText({ top: `${ref.top}px`, left: `${ref.left}px` });
  }

  protected onListKeyDown(event: KeyboardEvent): void {
    const list = event.currentTarget as HTMLElement;
    const rows = [...list.querySelectorAll<HTMLElement>("[data-cmtc-row]")].filter(
      (row) => !row.closest("[inert]"),
    );
    if (rows.length === 0) return;
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const index = active ? rows.indexOf(active) : -1;

    if (event.key === "Escape") {
      if (this.openId() !== null) {
        event.preventDefault();
        this.openStateChange.set(null);
        return;
      }
      const item = active?.closest<HTMLElement>(".ui-cmtc__item");
      if (item && item.hasAttribute("data-expanded")) {
        const roster = [...list.querySelectorAll<HTMLElement>(".ui-cmtc__item")];
        const position = roster.indexOf(item);
        const commit = position >= 0 ? this.items()[position] : undefined;
        if (commit) {
          event.preventDefault();
          this.toggleBranch(commit);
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
  }
}
