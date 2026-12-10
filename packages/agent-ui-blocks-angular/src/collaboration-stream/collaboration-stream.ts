import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  TemplateRef,
  afterNextRender,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import "@danzatsu/agent-ui-core/css/collaboration-stream/collaboration-stream.css";

export type StreamKind = "ask" | "reply" | "handoff" | "share" | "question" | "spawn";

export interface StreamAgent {
  id: string;
  name: string;
  model?: string;
  avatar?: TemplateRef<unknown>;
}

export interface StreamAttachment {
  label: string;
  kind?: string;
  preview?: string;
  meta?: string;
}

export interface StreamDetailItem {
  label: string;
  detail?: string;
  icon?: TemplateRef<unknown>;
}

export interface StreamDetails {
  facts?: { label: string; value: string }[];
  items?: (string | StreamDetailItem)[];
}

export interface StreamMessage {
  id: string;
  from: string;
  to: string | string[];
  kind: StreamKind;
  text: string;
  at?: number | string;
  replyTo?: string;
  typing?: boolean;
  attachments?: StreamAttachment[];
  details?: StreamDetails;
}

export interface StreamSend {
  text: string;
  to: string[];
  replyTo?: string;
}

export interface CollaborationStreamProps {
  agents: StreamAgent[];
  messages: StreamMessage[];
  task?: string;
  live?: boolean;
  selected?: string | null;
  onSelectedChange?: (id: string | null) => void;
  focusAgent?: string | null;
  onFocusAgentChange?: (id: string | null) => void;
  onSend?: (input: StreamSend) => void;
  placeholder?: string;
  logos?: Record<string, TemplateRef<unknown>>;
  maxHeight?: number;
  title?: string;
  className?: string;
}

const PALETTE = [
  "rgba(0, 96, 226, 0.78)",
  "rgba(166, 81, 240, 0.85)",
  "rgba(20, 179, 240, 0.8)",
  "rgba(240, 120, 60, 0.85)",
  "rgba(236, 72, 153, 0.8)",
  "rgba(46, 160, 100, 0.85)",
];

const PIXEL_MASKS = [
  0b111_111_000, 0b111_010_111, 0b111_000_111, 0b110_110_110, 0b011_101_110, 0b101_010_101,
];
const PIXEL_CELLS = [0, 120, 240, 120, 240, 360, 240, 360, 480].map((delay, cell) => ({
  key: `pixel-${cell}`,
  delay,
  bit: 1 << cell,
}));
const ALL_PIXELS = 0b111_111_111;

const DEFAULT_PLACEHOLDER = "Message the agents – @ to name one";
const FRESH_MS = 460;
const FLASH_MS = 1400;
const RECIPIENT_CAP = 3;
const CODE_LABEL = /\.(tsx?|jsx?|json|css|py)$/i;

const FOLDER_EXTS: Record<string, true> = { zip: true, tar: true, gz: true, rar: true, "7z": true };
const TABLE_EXTS: Record<string, true> = { csv: true, tsv: true, xls: true, xlsx: true };
const DOC_EXTS: Record<string, true> = {
  md: true,
  txt: true,
  log: true,
  pdf: true,
  doc: true,
  docx: true,
  rtf: true,
};

type AttachmentKind = "code" | "folder" | "table" | "doc";

function calmMotion(): boolean {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function toList(to: string | string[] | undefined): string[] {
  if (to === undefined) return [];
  return Array.isArray(to) ? to : [to];
}

function sameTo(a: string | string[], b: string | string[]): boolean {
  const left = toList(a);
  const right = toList(b);
  return left.length === right.length && left.every((id, index) => id === right[index]);
}

function stampOf(at: number | string | undefined): string {
  if (at === undefined) return "";
  if (typeof at === "string") return at;
  const seconds = Math.max(0, Math.round(at));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function shortLabel(label: string, limit = 40): string {
  if (label.length <= limit) return label;
  const tail = Math.min(16, Math.floor(limit / 2.5));
  return `${label.slice(0, limit - tail - 1).trimEnd()}…${label.slice(-tail)}`;
}

function attachmentKind(attachment: StreamAttachment): AttachmentKind {
  const declared = attachment.kind?.toLowerCase();
  if (declared === "code" || declared === "folder" || declared === "table" || declared === "doc") {
    return declared;
  }
  const label = attachment.label.trim();
  if (label.endsWith("/")) return "folder";
  const dot = label.lastIndexOf(".");
  const ext = dot === -1 ? "" : label.slice(dot + 1).toLowerCase();
  if (TABLE_EXTS[ext]) return "table";
  if (DOC_EXTS[ext]) return "doc";
  if (FOLDER_EXTS[ext]) return "folder";
  return "code";
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const MENU_SEQ = { value: 0 };

interface LogoPart {
  key: string;
  text: string;
  logo?: TemplateRef<unknown>;
}

@Component({
  selector: "dz-crsc-mark",
  imports: [NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    @if (avatar()) {
      <span class="ui-crsc__logo" [attr.data-busy]="busy() ? '' : null" aria-hidden="true">
        <ng-container [ngTemplateOutlet]="avatar()" />
      </span>
    } @else {
      <span
        class="ui-crsc__mark"
        [attr.data-you]="you() ? '' : null"
        [attr.data-busy]="busy() ? '' : null"
        aria-hidden="true"
        [attr.style]="color() ? '--ui-crsc-c: ' + color() : null"
      >
        @for (pixel of lights(); track pixel.key) {
          <i
            [attr.data-on]="pixel.on ? '' : null"
            [attr.style]="'animation-delay: ' + pixel.delay + 'ms'"
          ></i>
        }
      </span>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class CollabMark {
  readonly agentIndex = input.required<number>();
  readonly you = input(false);
  readonly busy = input(false);
  readonly color = input<string>();
  readonly avatar = input<TemplateRef<unknown> | undefined>();
  protected readonly pixels = PIXEL_CELLS;
  protected readonly lights = computed(() => {
    const bits = this.you()
      ? ALL_PIXELS
      : (PIXEL_MASKS[this.agentIndex() % PIXEL_MASKS.length] ?? PIXEL_MASKS[0]!);
    return PIXEL_CELLS.map((pixel) => ({ ...pixel, on: (bits & pixel.bit) !== 0 }));
  });
}

const TOOL_PATHS = ["M3.8 3.6 1.6 6l2.2 2.4M8.2 3.6 10.4 6 8.2 8.4", "M6.9 2.8 5.1 9.2"];
const DOC_PATHS = [
  "M3.3 1h3.9L10 3.8v6.4c0 .72-.58 1.3-1.3 1.3H3.3c-.72 0-1.3-.58-1.3-1.3V2.3C2 1.58 2.58 1 3.3 1Z",
  "M7.2 1v1.8c0 .55.45 1 1 1H10Z",
  "M3.6 6h4.8M3.6 7.6h4.8M3.6 9.2h3.2",
];
const FOLDER_PATHS = [
  "M1.6 3.3c0-.5.4-.9.9-.9h2c.31 0 .6.16.77.43l.46.72h3.67c.5 0 .9.4.9.9v4.25c0 .5-.4.9-.9.9H2.5c-.5 0-.9-.4-.9-.9V3.3Z",
  "M1.6 5.1h8.8",
];

@Component({
  selector: "dz-crsc-icon",
  styles: [":where(:host) { display: contents; }"],
  template: `
    @switch (kind()) {
      @case ("link") {
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path
            d="M5.2 7.6 4.4 8.4a1.9 1.9 0 0 1-2.7-2.7l1.6-1.6a1.9 1.9 0 0 1 2.7 0"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinecap="round"
            opacity="0.5"
          />
          <path
            d="M6.8 4.4l.8-.8a1.9 1.9 0 0 1 2.7 2.7L8.7 7.9a1.9 1.9 0 0 1-2.7 0"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        </svg>
      }
      @case ("table") {
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path
            d="M3.3 1h3.9L10 3.8v6.4c0 .72-.58 1.3-1.3 1.3H3.3c-.72 0-1.3-.58-1.3-1.3V2.3C2 1.58 2.58 1 3.3 1Z"
            fill="currentColor"
            opacity="0.45"
          />
          <path d="M7.2 1v1.8c0 .55.45 1 1 1H10Z" fill="currentColor" />
          <rect x="3.4" y="5.6" width="2.3" height="1.6" rx="0.4" fill="currentColor" />
          <rect x="6.3" y="5.6" width="2.3" height="1.6" rx="0.4" fill="currentColor" />
          <rect x="3.4" y="7.8" width="2.3" height="1.6" rx="0.4" fill="currentColor" />
          <rect x="6.3" y="7.8" width="2.3" height="1.6" rx="0.4" fill="currentColor" />
        </svg>
      }
      @case ("folder") {
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path [attr.d]="folderPaths[0]" fill="currentColor" opacity="0.45" />
          <path [attr.d]="folderPaths[1]" stroke="currentColor" strokeWidth="1" />
        </svg>
      }
      @case ("doc") {
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path [attr.d]="docPaths[0]" fill="currentColor" opacity="0.45" />
          <path [attr.d]="docPaths[1]" fill="currentColor" />
          <path
            [attr.d]="docPaths[2]"
            stroke="currentColor"
            strokeWidth="1"
            strokeLinecap="round"
          />
        </svg>
      }
      @default {
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path
            [attr.d]="toolPaths[0]"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            [attr.d]="toolPaths[1]"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinecap="round"
            opacity="0.5"
          />
        </svg>
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class CollabAttachmentIcon {
  readonly attachment = input.required<StreamAttachment>();
  protected readonly toolPaths = TOOL_PATHS;
  protected readonly docPaths = DOC_PATHS;
  protected readonly folderPaths = FOLDER_PATHS;
  protected readonly kind = computed(() => {
    const attachment = this.attachment();
    if (attachment.kind?.toLowerCase() === "link") return "link";
    return attachmentKind(attachment);
  });
}

interface Sheet {
  head: string[];
  rows: string[][];
}
interface DocRow {
  key: string;
  heading?: string;
  text: string;
}

@Component({
  selector: "dz-crsc-preview",
  styles: [":where(:host) { display: contents; }"],
  template: `
    @if (!text()) {
      <p class="ui-crsc__window-empty">{{ "No preview for " + attachment().label }}</p>
    } @else if (kind() === "table") {
      <table class="ui-crsc__sheet">
        @if (sheet().head.length) {
          <thead>
            <tr>
              @for (cell of sheet().head; track $index) {
                <th>{{ cell }}</th>
              }
            </tr>
          </thead>
        }
        <tbody>
          @for (row of sheet().rows; track $index) {
            <tr>
              @for (cell of row; track $index) {
                <td>{{ cell }}</td>
              }
            </tr>
          }
        </tbody>
      </table>
    } @else if (kind() === "folder") {
      <ul class="ui-crsc__tree">
        @for (line of lines(); track $index) {
          <li>
            @if (line.endsWith("/")) {
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                <path [attr.d]="folderPaths[0]" fill="currentColor" opacity="0.45" />
                <path [attr.d]="folderPaths[1]" stroke="currentColor" strokeWidth="1" />
              </svg>
            } @else {
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                <path [attr.d]="docPaths[0]" fill="currentColor" opacity="0.45" />
                <path [attr.d]="docPaths[1]" fill="currentColor" />
                <path
                  [attr.d]="docPaths[2]"
                  stroke="currentColor"
                  strokeWidth="1"
                  strokeLinecap="round"
                />
              </svg>
            }
            {{ line }}
          </li>
        }
      </ul>
    } @else if (markdown()) {
      <div class="ui-crsc__doc">
        @for (row of docRows(); track row.key) {
          @if (row.heading !== undefined) {
            <p class="ui-crsc__doc-h">{{ row.heading }}</p>
          } @else {
            <p>{{ row.text }}</p>
          }
        }
      </div>
    } @else {
      <pre class="ui-crsc__doc" [attr.data-code]="code() ? '' : null">{{ text() }}</pre>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class CollabPreview {
  readonly attachment = input.required<StreamAttachment>();
  protected readonly folderPaths = FOLDER_PATHS;
  protected readonly docPaths = DOC_PATHS;
  protected readonly text = computed(() => this.attachment().preview?.trim() ?? "");
  protected readonly kind = computed(() => attachmentKind(this.attachment()));
  protected readonly markdown = computed(() => /\.md$/i.test(this.attachment().label));
  protected readonly code = computed(
    () => CODE_LABEL.test(this.attachment().label) || this.attachment().kind === "tool",
  );
  protected readonly lines = computed(() => this.text().split(/\r?\n/));
  protected readonly sheet = computed<Sheet>(() => {
    const [head, ...rows] = this.text()
      .split(/\r?\n/)
      .map((line) => line.split(","));
    return { head: head ?? [], rows };
  });
  protected readonly docRows = computed<DocRow[]>(() => {
    const rows = this.text()
      .split(/\r?\n/)
      .filter((line, index, all) => line || !(all[index - 1] ?? "").startsWith("#"));
    return rows.map((row, index) => {
      const heading = /^#{1,3}\s+(.*)$/.exec(row);
      return {
        key: `${row}#${index}`,
        heading: heading ? heading[1] : undefined,
        text: row || "\u00A0",
      };
    });
  });
}

interface TabEntry {
  id: string | null;
  label: string;
  agent: StreamAgent | undefined;
  index: number;
}

interface QuoteWho {
  id: string;
  name: string;
  index: number;
}

interface DetailItem {
  key: string;
  label: string;
  detail?: string;
  icon?: TemplateRef<unknown>;
}

interface MessageRow {
  message: StreamMessage;
  previous: StreamMessage | undefined;
  index: number;
  fromName: string;
  recipients: string[];
  recipientNames: string;
  same: boolean;
  isPicked: boolean;
  attention: boolean;
  retained: boolean;
  fresh: boolean;
  flash: boolean;
  at: string;
  quoted: StreamMessage | undefined;
  quoteAbove: boolean;
  showQuote: boolean;
  plainQuote: boolean;
  quotePrefix: boolean;
  quoteWho: QuoteWho[];
  quoteMore: number;
  detailsItems: DetailItem[];
}

@Component({
  selector: "dz-collaboration-stream",
  imports: [CollabMark, CollabAttachmentIcon, CollabPreview, NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      #root
      [attr.class]="rootClass()"
      [attr.data-picking]="keeps() ? '' : null"
      (keydown)="onRootKeyDown($event)"
    >
      <div class="ui-crsc__top">
        <div
          #tabsBar
          class="ui-crsc__tabs"
          role="toolbar"
          tabindex="-1"
          [attr.aria-label]="toolbarLabel()"
          [attr.data-more]="more() || null"
          (keydown)="onTabsKeyDown($event)"
        >
          @for (tab of tabs(); track tab.id ?? "everyone") {
            <button
              #tabButton
              type="button"
              class="ui-crsc__tab"
              [attr.aria-pressed]="activeAgentState.value() === tab.id"
              [attr.tabindex]="tabFocus() === tab.id ? 0 : -1"
              [attr.title]="tabTitle(tab)"
              (focus)="tabFocus.set(tab.id)"
              (click)="onTabClick(tab)"
            >
              @if (tab.id !== null) {
                <dz-crsc-mark
                  [agentIndex]="tab.agent ? agentIndex(tab.agent.id) : 0"
                  [you]="tab.id === 'you'"
                  [color]="tab.agent ? paletteOf(tab.agent.id) : undefined"
                  [avatar]="tab.agent?.avatar"
                />
              }
              @if (tab.id === null) {
                {{ tab.label }}
              } @else {
                <span class="ui-crsc__tab-name" dir="auto">{{ tab.label }}</span>
              }
            </button>
          }
        </div>
        @if (live()) {
          <span class="ui-crsc__live">
            <span class="ui-crsc__pulse" aria-hidden="true"></span>
            Live
          </span>
        }
      </div>

      <div class="ui-crsc__panel">
        <div
          #scroll
          class="ui-crsc__scroll"
          [attr.style]="
            showComposer() ? 'height: ' + maxHeight() + 'px' : 'max-height: ' + maxHeight() + 'px'
          "
          (scroll)="onScroll()"
        >
          @if (messages().length === 0) {
            <p class="ui-crsc__empty">
              {{ live() ? "Waiting for the first message…" : "No messages in this run" }}
            </p>
          } @else {
            <div
              #stream
              class="ui-crsc__stream"
              role="log"
              [attr.aria-label]="title()"
              [attr.aria-live]="live() ? 'polite' : null"
              (keydown)="onStreamKeyDown($event)"
            >
              @for (row of rows(); track row.message.id) {
                @if (row.message.kind === "spawn" && row.recipients.length === 1) {
                  <div
                    [attr.tabindex]="rovingId() === row.message.id ? 0 : -1"
                    class="ui-crsc__system"
                    [attr.data-stream-id]="row.message.id"
                    [attr.data-same]="row.same ? '' : null"
                    [attr.data-fresh]="row.fresh ? '' : null"
                    [attr.data-kept]="row.retained ? '' : null"
                    [attr.aria-label]="
                      row.fromName + ' started ' + row.recipientNames + ': ' + row.message.text
                    "
                    (focus)="onMessageFocus(row.message.id, $event)"
                    (click)="pick(row.message.id)"
                    (keydown)="onActivate($event, row.message.id)"
                  >
                    <span class="ui-crsc__system-text" dir="auto" [attr.title]="row.message.text">
                      {{ row.fromName + " started" }}
                      <span class="ui-crsc__system-name">{{ row.recipientNames }}</span>
                    </span>
                  </div>
                } @else {
                  <div
                    [attr.tabindex]="rovingId() === row.message.id ? 0 : -1"
                    class="ui-crsc__msg"
                    [attr.data-stream-id]="row.message.id"
                    [attr.data-you]="row.message.from === 'you' ? '' : null"
                    [attr.data-typing]="row.message.typing ? '' : null"
                    [attr.data-selected]="row.isPicked ? '' : null"
                    [attr.aria-current]="row.isPicked ? 'true' : null"
                    [attr.data-same]="row.same ? '' : null"
                    [attr.data-fresh]="row.fresh ? '' : null"
                    [attr.data-kept]="row.retained ? '' : null"
                    [attr.data-flash]="row.flash ? '' : null"
                    [attr.aria-label]="messageLabel(row)"
                    (focus)="onMessageFocus(row.message.id, $event)"
                    (click)="onMessageClick(row)"
                    (keydown)="onActivate($event, row.message.id)"
                  >
                    @if (!row.same) {
                      <span class="ui-crsc__side">
                        <dz-crsc-mark
                          [agentIndex]="agentIndex(row.message.from)"
                          [you]="row.message.from === 'you'"
                          [busy]="row.message.typing === true"
                          [color]="
                            row.message.from === 'you' ? undefined : paletteOf(row.message.from)
                          "
                          [avatar]="agentOf(row.message.from)?.avatar"
                        />
                      </span>
                    }
                    <div class="ui-crsc__body">
                      @if (!row.same) {
                        <div class="ui-crsc__head">
                          <span class="ui-crsc__from" dir="auto">{{ row.fromName }}</span>
                          @if (row.message.kind === "handoff") {
                            <span class="ui-crsc__tag">Handoff</span>
                          }
                          @if (row.attention) {
                            <span class="ui-crsc__needs">Needs you</span>
                          }
                          @if (row.attention && showComposer()) {
                            <button
                              type="button"
                              class="ui-crsc__reply"
                              [attr.tabindex]="rovingId() === row.message.id ? 0 : -1"
                              [attr.aria-label]="'Reply to ' + row.fromName"
                              (pointerdown)="$event.stopPropagation()"
                              (click)="onReplyClick($event, row.message.id)"
                            >
                              Reply
                            </button>
                          }
                          @if (row.at && !row.message.typing) {
                            <span class="ui-crsc__at">{{ row.at }}</span>
                          }
                        </div>
                      }

                      @if (row.showQuote && row.quoted) {
                        <button
                          type="button"
                          class="ui-crsc__quote"
                          tabindex="-1"
                          [attr.aria-label]="
                            'Replying to ' +
                            nameOf(row.quoted.from) +
                            ': ' +
                            row.quoted.text +
                            ' – show it'
                          "
                          (click)="onQuoteClick($event, row.quoted.id)"
                        >
                          <span class="ui-crsc__quote-name" dir="auto">
                            @if (row.quotePrefix) {
                              <span class="ui-crsc__quote-to">to</span>
                            }
                            <dz-crsc-mark
                              [agentIndex]="agentIndex(row.quoted.from)"
                              [you]="row.quoted.from === 'you'"
                              [color]="
                                row.quoted.from === 'you' ? undefined : paletteOf(row.quoted.from)
                              "
                              [avatar]="agentOf(row.quoted.from)?.avatar"
                            />
                            {{ nameOf(row.quoted.from) }}
                          </span>
                          <span class="ui-crsc__quote-text" dir="auto">{{ row.quoted.text }}</span>
                        </button>
                      } @else if (row.plainQuote) {
                        <span class="ui-crsc__quote" data-only="">
                          <span class="ui-crsc__quote-name" dir="auto">
                            <span class="ui-crsc__quote-to">to</span>
                            @if (row.recipients.includes("all")) {
                              Everyone
                            } @else {
                              @for (who of row.quoteWho; track who.id) {
                                <span class="ui-crsc__quote-who">
                                  <dz-crsc-mark
                                    [agentIndex]="who.index"
                                    [you]="who.id === 'you'"
                                    [color]="who.id === 'you' ? undefined : paletteOf(who.id)"
                                    [avatar]="agentOf(who.id)?.avatar"
                                  />
                                  {{ who.name }}
                                </span>
                              }
                            }
                            @if (row.quoteMore) {
                              <span class="ui-crsc__quote-more" [attr.title]="row.recipientNames">{{
                                "+" + row.quoteMore
                              }}</span>
                            }
                          </span>
                        </span>
                      }

                      @if (row.message.typing) {
                        <span class="ui-crsc__shimmer" data-text="Writing…">Writing…</span>
                      } @else {
                        <p class="ui-crsc__text" dir="auto">
                          @for (part of logoParts(row.message.text); track part.key) {
                            @if (part.logo) {
                              <span class="ui-crsc__co">
                                <span class="ui-crsc__co-logo" aria-hidden="true">
                                  <ng-container [ngTemplateOutlet]="part.logo" />
                                </span>
                                {{ part.text }}
                              </span>
                            } @else {
                              {{ part.text }}
                            }
                          }
                        </p>
                      }

                      @if (!row.message.typing && row.message.attachments?.length) {
                        <div class="ui-crsc__files" dir="auto">
                          @for (attachment of row.message.attachments!; track $index) {
                            <button
                              type="button"
                              class="ui-crsc__file"
                              [attr.title]="attachment.label"
                              [attr.aria-label]="'Open ' + attachment.label"
                              aria-haspopup="dialog"
                              [attr.tabindex]="rovingId() === row.message.id ? 0 : -1"
                              (keydown)="$event.stopPropagation()"
                              (click)="onAttachmentClick($event, row.message.id, $index)"
                            >
                              <dz-crsc-icon [attachment]="attachment" />
                              <span class="ui-crsc__file-name" dir="auto">
                                {{
                                  attachment.kind === "link" || attachment.kind === "tool"
                                    ? attachment.label
                                    : shortLabel(attachment.label)
                                }}
                              </span>
                            </button>
                          }
                        </div>
                      }
                    </div>

                    @if (row.message.details) {
                      <div
                        class="ui-crsc__more"
                        [attr.inert]="row.isPicked ? null : ''"
                        [attr.data-open]="row.isPicked ? '' : null"
                      >
                        <div
                          class="ui-crsc__card"
                          (click)="$event.stopPropagation()"
                          (keydown)="$event.stopPropagation()"
                        >
                          @if (row.message.details.facts?.length) {
                            <dl class="ui-crsc__facts">
                              @for (fact of row.message.details.facts!; track fact.label) {
                                <div>
                                  <dt>{{ fact.label }}</dt>
                                  <dd>{{ fact.value }}</dd>
                                </div>
                              }
                            </dl>
                          }
                          @if (row.detailsItems.length) {
                            <ul class="ui-crsc__items">
                              @for (item of row.detailsItems; track item.key) {
                                <li class="ui-crsc__item">
                                  <span class="ui-crsc__tile" aria-hidden="true">
                                    @if (item.icon) {
                                      <ng-container [ngTemplateOutlet]="item.icon" />
                                    } @else {
                                      <span class="ui-crsc__tile-dot"></span>
                                    }
                                  </span>
                                  <span
                                    class="ui-crsc__item-label"
                                    dir="auto"
                                    [attr.title]="item.label"
                                    >{{ item.label }}</span
                                  >
                                  @if (item.detail) {
                                    <span
                                      class="ui-crsc__item-detail"
                                      dir="auto"
                                      [attr.title]="item.detail"
                                      >{{ item.detail }}</span
                                    >
                                  }
                                </li>
                              }
                            </ul>
                          }
                        </div>
                      </div>
                    }
                  </div>
                }
              }
            </div>
          }
        </div>

        @if (newCount() > 0) {
          <button type="button" class="ui-crsc__new" (click)="showLatest()">
            {{ newCount() + " new ↓" }}
          </button>
        }

        @if (preview(); as preview) {
          @if (previewMessage(); as previewMessage) {
            @if (previewAttachment(); as previewAttachment) {
              <div class="ui-crsc__preview" (pointerdown)="onPreviewBackdrop($event)">
                <div
                  #window
                  class="ui-crsc__window"
                  role="dialog"
                  aria-modal="true"
                  [attr.aria-label]="previewAttachment.label"
                >
                  <div class="ui-crsc__window-head">
                    <span class="ui-crsc__window-icon">
                      <dz-crsc-icon [attachment]="previewAttachment" />
                    </span>
                    <span class="ui-crsc__window-title">
                      <span class="ui-crsc__window-name">{{ previewAttachment.label }}</span>
                      <span class="ui-crsc__window-meta">
                        <dz-crsc-mark
                          [agentIndex]="agentIndex(previewMessage.from)"
                          [you]="previewMessage.from === 'you'"
                          [color]="
                            previewMessage.from === 'you'
                              ? undefined
                              : paletteOf(previewMessage.from)
                          "
                          [avatar]="agentOf(previewMessage.from)?.avatar"
                        />
                        {{ previewMeta(previewMessage, previewAttachment) }}
                      </span>
                    </span>
                    <button
                      type="button"
                      class="ui-crsc__preview-close"
                      aria-label="Close preview"
                      (click)="closePreview()"
                    >
                      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                        <path
                          d="M4.6 4.6 11.4 11.4M11.4 4.6 4.6 11.4"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                        />
                      </svg>
                    </button>
                  </div>
                  <div class="ui-crsc__window-body" tabindex="0">
                    <dz-crsc-preview [attachment]="previewAttachment" />
                  </div>
                </div>
              </div>
            }
          }
        }
      </div>

      @if (showComposer()) {
        <div class="ui-crsc__composer">
          @if (menuShown()) {
            <ul class="ui-crsc__menu" role="listbox" [attr.id]="menuId" aria-label="Agents">
              @for (agent of options(); track agent.id; let index = $index) {
                <li
                  class="ui-crsc__option"
                  role="option"
                  [attr.aria-selected]="index === measuredOption()"
                  (pointerdown)="onOptionPointerDown($event, agent)"
                  (pointerenter)="activeOption.set(index)"
                >
                  <dz-crsc-mark
                    [agentIndex]="agentIndex(agent.id)"
                    [color]="paletteOf(agent.id)"
                    [avatar]="agent.avatar"
                  />
                  <span dir="auto">{{ agent.name }}</span>
                  @if (agent.model) {
                    <span class="ui-crsc__option-model">{{ agent.model }}</span>
                  }
                </li>
              }
            </ul>
          }
          <div class="ui-crsc__write" (click)="focusField()">
            @if (replyMessage(); as replyMessage) {
              <div class="ui-crsc__quote ui-crsc__quote--draft">
                <span class="ui-crsc__quote-name" dir="auto">
                  <span class="ui-crsc__quote-to">to</span>
                  <dz-crsc-mark
                    [agentIndex]="agentIndex(replyMessage.from)"
                    [you]="replyMessage.from === 'you'"
                    [color]="replyMessage.from === 'you' ? undefined : paletteOf(replyMessage.from)"
                    [avatar]="agentOf(replyMessage.from)?.avatar"
                  />
                  {{ nameOf(replyMessage.from) }}
                  <button
                    type="button"
                    class="ui-crsc__unreply"
                    aria-label="Don't reply to this message"
                    (click)="onUnreply($event)"
                  >
                    ×
                  </button>
                </span>
                <span class="ui-crsc__quote-text" dir="auto">{{ replyMessage.text }}</span>
              </div>
            }
            <textarea
              #field
              class="ui-crsc__field"
              rows="1"
              role="combobox"
              [value]="text()"
              [attr.placeholder]="
                replyMessage() ? 'Answer ' + nameOf(replyMessage()!.from) + '…' : placeholder()
              "
              aria-label="Message the agents"
              aria-autocomplete="list"
              [attr.aria-expanded]="menuShown()"
              [attr.aria-controls]="menuId"
              (input)="onFieldInput($event)"
              (blur)="menuOpen.set(false)"
              (keydown)="onFieldKeyDown($event)"
            ></textarea>
            <div class="ui-crsc__tools">
              <button
                type="button"
                class="ui-crsc__at-btn"
                aria-label="Name an agent"
                [attr.aria-expanded]="menuShown()"
                (pointerdown)="$event.preventDefault()"
                (click)="onAtClick()"
              >
                @
              </button>
              <span class="ui-crsc__for">
                @if (named().length === 0) {
                  to everyone
                } @else {
                  to
                  @for (who of namedWho(); track who.id) {
                    <span class="ui-crsc__for-who">
                      <dz-crsc-mark
                        [agentIndex]="who.index"
                        [color]="paletteOf(who.id)"
                        [avatar]="agentOf(who.id)?.avatar"
                      />
                      {{ who.name }}
                    </span>
                  }
                  @if (namedMore()) {
                    <span class="ui-crsc__for-more" [attr.title]="namedNames()">{{
                      "+" + namedMore()
                    }}</span>
                  }
                }
              </span>
              <button
                type="button"
                class="ui-crsc__send"
                aria-label="Send"
                [disabled]="!text().trim()"
                (click)="send()"
              >
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M12 5.5V19"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M18 11C18 11 13.5811 5.00001 12 5C10.4188 4.99999 6 11 6 11"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CollaborationStream {
  readonly agents = input.required<StreamAgent[]>();
  readonly messages = input.required<StreamMessage[]>();
  readonly task = input<string>();
  readonly live = input(false);
  readonly selected = input<string | null | undefined>();
  readonly onSelectedChange = output<string | null>();
  readonly focusAgent = input<string | null | undefined>();
  readonly onFocusAgentChange = output<string | null>();
  readonly onSend = input<((input: StreamSend) => void) | undefined>();
  readonly placeholder = input(DEFAULT_PLACEHOLDER);
  readonly logos = input<Record<string, TemplateRef<unknown>>>();
  readonly maxHeight = input(520);
  readonly title = input("Agent chat");
  readonly className = input("");

  protected readonly menuId = `dz-crsc-menu-${(MENU_SEQ.value += 1)}`;

  protected readonly pickedState = useChange<string | null>(
    () => this.selected(),
    null,
    (next) => this.onSelectedChange.emit(next),
  );
  protected readonly activeAgentState = useChange<string | null>(
    () => this.focusAgent(),
    null,
    (next) => this.onFocusAgentChange.emit(next),
  );

  protected readonly text = signal("");
  protected readonly reply = signal<string | null>(null);
  protected readonly menuOpen = signal(false);
  protected readonly menuQuery = signal("");
  protected readonly activeOption = signal(0);
  protected readonly preview = signal<{ messageId: string; index: number } | null>(null);
  protected readonly fresh = signal<ReadonlySet<string>>(new Set());
  protected readonly flash = signal<string | null>(null);
  protected readonly more = signal<"" | "start" | "end" | "both">("");
  protected readonly newCount = signal(0);
  protected readonly focusedId = signal<string | null>(null);
  protected readonly tabFocus = signal<string | null>(null);

  private bottom = true;
  private seen: Set<string> | null = null;
  private previousLength: number | null = null;
  private previewTrigger: HTMLElement | null = null;
  private readonly timers: number[] = [];

  private readonly rootRef = viewChild<ElementRef<HTMLElement>>("root");
  private readonly tabsRef = viewChild<ElementRef<HTMLElement>>("tabsBar");
  private readonly streamRef = viewChild<ElementRef<HTMLElement>>("stream");
  private readonly scrollRef = viewChild<ElementRef<HTMLElement>>("scroll");
  private readonly fieldRef = viewChild<ElementRef<HTMLTextAreaElement>>("field");
  private readonly windowRef = viewChild<ElementRef<HTMLElement>>("window");

  protected readonly rootClass = computed(() => cn("ui-crsc", this.className()));

  protected readonly showComposer = computed(() => Boolean(this.onSend()));
  protected readonly activeAgent = computed(() => this.activeAgentState.value());

  protected readonly shown = computed(() => {
    const active = this.activeAgent();
    const messages = this.messages();
    return active === null
      ? messages
      : messages.filter(
          (message) => message.from === active || toList(message.to).includes(active),
        );
  });

  protected readonly tabs = computed<TabEntry[]>(() => {
    const present: string[] = [];
    for (const message of this.messages()) {
      if (message.kind === "spawn" || present.includes(message.from)) continue;
      if (message.from === "you" || this.agents().some((entry) => entry.id === message.from)) {
        present.push(message.from);
      }
    }
    return [
      { id: null, label: "Everyone", agent: undefined, index: 0 },
      ...present.map((id, index) => ({
        id,
        label: id === "you" ? "You" : (this.agents().find((entry) => entry.id === id)?.name ?? id),
        agent: this.agents().find((entry) => entry.id === id),
        index: index + 1,
      })),
    ];
  });

  private readonly selectedId = computed(() => {
    const picked = this.pickedState.value();
    return picked !== null && this.messages().some((message) => message.id === picked)
      ? picked
      : null;
  });
  protected readonly keeps = computed(
    () => this.selectedId() !== null || this.activeAgent() !== null,
  );

  private readonly answered = computed(
    () =>
      new Set(
        this.messages()
          .filter((message) => message.from === "you" && Boolean(message.replyTo))
          .map((message) => message.replyTo!),
      ),
  );

  protected readonly rovingId = computed(() => {
    const focused = this.focusedId();
    if (focused !== null && this.messages().some((message) => message.id === focused)) {
      return focused;
    }
    const shown = this.shown();
    return shown[shown.length - 1]?.id ?? null;
  });

  protected readonly previewMessage = computed(() => {
    const preview = this.preview();
    return preview
      ? this.messages().find((message) => message.id === preview.messageId)
      : undefined;
  });
  protected readonly previewAttachment = computed(() => {
    const preview = this.preview();
    const message = this.previewMessage();
    return preview && message ? message.attachments?.[preview.index] : undefined;
  });
  protected readonly replyMessage = computed(() => {
    const reply = this.reply();
    return reply ? this.messages().find((message) => message.id === reply) : undefined;
  });

  protected readonly named = computed(() => {
    const ids = new Set<string>();
    const reply = this.replyMessage();
    if (reply) ids.add(reply.from);
    const text = this.text().toLowerCase();
    for (const agent of [...this.agents()]
      .toSorted((a, b) => b.name.length - a.name.length)
      .filter((entry) => text.includes(`@${entry.name.toLowerCase()}`))) {
      ids.add(agent.id);
    }
    ids.delete("you");
    return [...ids];
  });

  protected readonly namedWho = computed<QuoteWho[]>(() => {
    const ids = this.named();
    return ids
      .slice(0, ids.length > RECIPIENT_CAP ? 2 : RECIPIENT_CAP)
      .map((id) => ({ id, name: this.nameOf(id), index: this.agentIndex(id) }));
  });
  protected readonly namedMore = computed(() => {
    const named = this.named();
    return named.length > RECIPIENT_CAP ? named.length - 2 : 0;
  });
  protected readonly namedNames = computed(() =>
    this.named()
      .map((id) => this.nameOf(id))
      .join(", "),
  );

  protected readonly options = computed(() => {
    const query = this.menuQuery().trim().toLowerCase();
    if (!query) return this.agents().slice(0, 6);
    return this.agents()
      .filter((agent) => agent.name.toLowerCase().includes(query))
      .slice(0, 6);
  });

  protected readonly measuredOption = computed(() =>
    Math.min(Math.max(this.activeOption(), 0), Math.max(this.options().length - 1, 0)),
  );
  protected readonly menuShown = computed(() => this.menuOpen() && this.options().length > 0);

  protected readonly rows = computed<MessageRow[]>(() => {
    const shown = this.shown();
    const messages = this.messages();
    return shown.map((message, index) => {
      const previous = shown[index - 1];
      const recipients = toList(message.to);
      const quoted = message.replyTo
        ? messages.find((entry) => entry.id === message.replyTo)
        : undefined;
      const quoteAbove = quoted !== undefined && previous?.id === quoted.id;
      const quoteWho = recipients
        .slice(0, recipients.length > RECIPIENT_CAP ? 2 : RECIPIENT_CAP)
        .map((id) => ({ id, name: this.nameOf(id), index: this.agentIndex(id) }));
      return {
        message,
        previous,
        index,
        fromName: this.nameOf(message.from),
        recipients,
        recipientNames: recipients.map((id) => this.nameOf(id)).join(", "),
        same: previous
          ? previous.kind !== "spawn" &&
            message.kind !== "spawn" &&
            previous.from === message.from &&
            sameTo(previous.to, message.to) &&
            !previous.typing
          : false,
        isPicked: this.pickedState.value() === message.id,
        attention:
          message.kind === "question" &&
          !message.typing &&
          recipients.includes("you") &&
          !this.answered().has(message.id),
        retained: this.keeps() && this.keepsMessage(message),
        fresh: this.fresh().has(message.id),
        flash: this.flash() === message.id,
        at: stampOf(message.at),
        quoted,
        quoteAbove,
        showQuote: quoted !== undefined && !quoteAbove,
        plainQuote:
          quoted === undefined &&
          !(previous
            ? previous.kind !== "spawn" &&
              message.kind !== "spawn" &&
              previous.from === message.from &&
              sameTo(previous.to, message.to) &&
              !previous.typing
            : false),
        quotePrefix: quoted !== undefined && recipients.includes(quoted.from),
        quoteWho,
        quoteMore:
          recipients.length > RECIPIENT_CAP && !recipients.includes("all")
            ? recipients.length - 2
            : 0,
        detailsItems: (message.details?.items ?? []).map((raw, at) =>
          typeof raw === "string"
            ? { key: `${raw}#${at}`, label: raw }
            : { key: `${raw.label}#${at}`, label: raw.label, detail: raw.detail, icon: raw.icon },
        ),
      };
    });
  });

  protected readonly toolbarLabel = computed(
    () => `${this.title()}${this.task() ? `: ${this.task()}` : ""} – show messages of`,
  );

  constructor() {
    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(() => {
      for (const timer of this.timers) window.clearTimeout(timer);
      this.timers.length = 0;
    });

    effect(() => {
      const messages = this.messages();
      const ids = messages.map((message) => message.id);
      if (this.seen === null) {
        this.seen = new Set(ids);
        return;
      }
      const seen = this.seen;
      const added = ids.filter((id) => !seen.has(id));
      for (const id of ids) seen.add(id);
      if (added.length === 0) return;
      this.fresh.set(new Set(added));
      this.later(() => this.fresh.set(new Set()), FRESH_MS);
    });

    afterRenderEffect(() => {
      const element = this.scrollRef()?.nativeElement;
      const length = this.messages().length;
      const added = this.previousLength === null ? 0 : length - this.previousLength;
      this.previousLength = length;
      if (!element) return;
      if (this.bottom) {
        element.scrollTo({
          top: element.scrollHeight,
          behavior: calmMotion() || added <= 0 ? "auto" : "smooth",
        });
      } else if (added > 0) {
        this.newCount.update((count) => count + added);
      }
    });

    afterRenderEffect(() => {
      const element = this.scrollRef()?.nativeElement;
      const last = this.messages()[this.messages().length - 1]?.typing;
      if (element && last !== undefined && this.bottom) {
        element.scrollTop = element.scrollHeight;
      }
    });

    afterNextRender(() => {
      const measure = (): void => {
        const element = this.tabsRef()?.nativeElement;
        if (!element) return;
        const start = element.scrollLeft > 2;
        const end = element.scrollLeft + element.clientWidth < element.scrollWidth - 2;
        this.more.set(start && end ? "both" : start ? "start" : end ? "end" : "");
      };
      measure();
      const element = this.tabsRef()?.nativeElement;
      if (!element) return;
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      element.addEventListener("scroll", measure, { passive: true });
      destroyRef.onDestroy(() => {
        observer.disconnect();
        element.removeEventListener("scroll", measure);
      });
    });

    effect((onCleanup) => {
      if (this.preview() === null) return;
      const windowElement = this.windowRef()?.nativeElement;

      const trigger = this.previewTrigger;
      windowElement?.querySelector<HTMLElement>(".ui-crsc__preview-close")?.focus();
      const onKey = (event: KeyboardEvent): void => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          this.closePreview();
          return;
        }
        if (event.key !== "Tab") return;
        const items = Array.from(
          windowElement?.querySelectorAll<HTMLElement>("button, [tabindex='0']") ?? [],
        );
        const active = document.activeElement;
        const current = items.findIndex((item) => item === active);
        if (current === -1) return;
        if (event.shiftKey ? current <= 0 : current === items.length - 1) {
          event.preventDefault();
          items[event.shiftKey ? items.length - 1 : 0]?.focus();
        }
      };
      document.addEventListener("keydown", onKey, true);
      onCleanup(() => {
        document.removeEventListener("keydown", onKey, true);
        trigger?.focus();
      });
    });

    effect((onCleanup) => {
      if (!this.keeps()) return;
      const onPointerDown = (event: PointerEvent): void => {
        const target = event.target;
        if (!(target instanceof Node)) return;
        if (this.windowRef()?.nativeElement?.contains(target)) return;
        const selectedId = this.selectedId();
        if (selectedId !== null && !this.itemElement(selectedId)?.contains(target)) {
          this.pickedState.set(null);
        }
        if (this.rootRef()?.nativeElement && !this.rootRef()!.nativeElement.contains(target)) {
          this.activeAgentState.set(null);
        }
      };
      document.addEventListener("pointerdown", onPointerDown);
      onCleanup(() => document.removeEventListener("pointerdown", onPointerDown));
    });
  }

  protected nameOf(id: string): string {
    if (id === "you") return "You";
    if (id === "all") return "everyone";
    return this.agentOf(id)?.name ?? id;
  }

  protected agentOf(id: string): StreamAgent | undefined {
    return this.agents().find((agent) => agent.id === id);
  }

  protected agentIndex(id: string): number {
    const index = this.agents().findIndex((agent) => agent.id === id);
    return index === -1 ? 0 : index;
  }

  protected paletteOf(id: string): string {
    return PALETTE[this.agentIndex(id) % PALETTE.length]!;
  }

  protected shortLabel(label: string): string {
    return shortLabel(label);
  }

  protected tabTitle(tab: TabEntry): string | null {
    if (tab.agent) return [tab.agent.name, tab.agent.model].filter(Boolean).join(" · ");
    return tab.id === "you" ? "You" : null;
  }

  protected messageLabel(row: MessageRow): string {
    const suffix = row.at ? `, ${row.at}` : "";
    return row.message.typing
      ? `${row.fromName} to ${row.recipientNames}${suffix}: writing…`
      : `${row.fromName} to ${row.recipientNames}${suffix}: ${row.message.text}`;
  }

  protected previewMeta(message: StreamMessage, attachment: StreamAttachment): string {
    const at = stampOf(message.at);
    return `${this.nameOf(message.from)}${at ? ` · ${at}` : ""}${attachment.meta ? ` · ${attachment.meta}` : ""}`;
  }

  protected logoParts(text: string): LogoPart[] {
    const logos = this.logos();
    const names = logos ? Object.keys(logos).filter(Boolean) : [];
    const keyed = (parts: string[]): LogoPart[] =>
      parts.map((part, index) => ({ key: `${part}#${index}`, text: part, logo: logos?.[part] }));
    if (names.length === 0) return keyed([text]);
    const sorted = [...names].toSorted((left, right) => right.length - left.length);
    const pattern = new RegExp(`(${sorted.map(escapeRegExp).join("|")})`, "g");
    return keyed(text.split(pattern));
  }

  protected keepsMessage(message: StreamMessage): boolean {
    const selectedId = this.selectedId();
    if (selectedId !== null) return message.id === selectedId;
    const active = this.activeAgent();
    if (active === null) return true;
    return (
      message.from === active ||
      toList(message.to).includes(active) ||
      (toList(message.to).includes("all") && message.from !== active)
    );
  }

  private itemElement(id: string): HTMLElement | undefined {
    return (
      this.streamRef()?.nativeElement.querySelector<HTMLElement>(
        `[data-stream-id="${id.replace(/["\\]/g, "\\$&")}"]`,
      ) ?? undefined
    );
  }

  private later(run: () => void, ms: number): void {
    const id = window.setTimeout(() => {
      const at = this.timers.indexOf(id);
      if (at !== -1) this.timers.splice(at, 1);
      run();
    }, ms);
    this.timers.push(id);
  }

  protected pick(id: string | null): void {
    if (id !== null) {
      this.focusedId.set(id);
      this.activeAgentState.set(null);
    }
    this.pickedState.set(this.pickedState.value() === id ? null : id);
  }

  protected onTabClick(tab: TabEntry): void {
    this.pickedState.set(null);
    this.activeAgentState.set(
      tab.id === null ? null : this.activeAgent() === tab.id ? null : tab.id,
    );
  }

  protected onActivate(event: KeyboardEvent, id: string): void {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    this.pick(id);
  }

  protected onMessageFocus(id: string, event: FocusEvent): void {
    if (event.target === event.currentTarget) this.focusedId.set(id);
  }

  protected onMessageClick(row: MessageRow): void {
    const opening = this.pickedState.value() !== row.message.id;
    this.pick(row.message.id);
    if (opening && row.message.details) {
      this.later(() => {
        this.itemElement(row.message.id)
          ?.querySelector(".ui-crsc__more")
          ?.scrollIntoView({ block: "nearest", behavior: calmMotion() ? "auto" : "smooth" });
      }, 340);
    }
  }

  protected onReplyClick(event: Event, id: string): void {
    event.stopPropagation();
    this.startReply(id);
  }

  protected onQuoteClick(event: Event, id: string): void {
    event.stopPropagation();
    this.jumpTo(id);
  }

  private startReply(id: string): void {
    this.reply.set(id);
    this.pickedState.set(null);
    requestAnimationFrame(() => this.fieldRef()?.nativeElement.focus());
  }

  private jumpTo(id: string): void {
    const element = this.itemElement(id);
    element?.scrollIntoView({ block: "nearest", behavior: calmMotion() ? "auto" : "smooth" });
    this.focusedId.set(id);
    this.flash.set(id);
    this.later(() => this.flash.update((current) => (current === id ? null : current)), FLASH_MS);
  }

  protected onAttachmentClick(event: Event, messageId: string, index: number): void {
    event.stopPropagation();
    this.openPreview(messageId, index, event.currentTarget as HTMLElement);
  }

  private openPreview(messageId: string, index: number, trigger: HTMLElement): void {
    this.previewTrigger = trigger;
    this.preview.set({ messageId, index });
  }

  protected onPreviewBackdrop(event: PointerEvent): void {
    if (event.target === event.currentTarget) this.closePreview();
  }

  protected closePreview(): void {
    this.preview.set(null);
  }

  protected showLatest(): void {
    const element = this.scrollRef()?.nativeElement;
    if (!element) return;
    element.scrollTo({
      top: element.scrollHeight,
      behavior: calmMotion() ? "auto" : "smooth",
    });
    this.newCount.set(0);
  }

  protected onScroll(): void {
    const element = this.scrollRef()?.nativeElement;
    if (!element) return;
    this.bottom = element.scrollHeight - element.scrollTop - element.clientHeight < 24;
    if (this.bottom) this.newCount.set(0);
  }

  protected onTabsKeyDown(event: KeyboardEvent): void {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const element = this.tabsRef()?.nativeElement;
    const buttons = Array.from(element?.querySelectorAll<HTMLButtonElement>(".ui-crsc__tab") ?? []);
    const active = document.activeElement;
    const current = buttons.findIndex((button) => button === active);
    if (current === -1) return;
    const rtl = element ? getComputedStyle(element).direction === "rtl" : false;
    const step =
      event.key === "ArrowRight" ? (rtl ? -1 : 1) : event.key === "ArrowLeft" ? (rtl ? 1 : -1) : 0;
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? buttons.length - 1
          : Math.min(buttons.length - 1, Math.max(0, current + step));
    event.preventDefault();
    buttons[next]?.focus();
    buttons[next]?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  protected onStreamKeyDown(event: KeyboardEvent): void {
    const element = this.streamRef()?.nativeElement;
    const items = Array.from(
      element?.querySelectorAll<HTMLElement>(".ui-crsc__msg, .ui-crsc__system") ?? [],
    );
    if (items.length === 0) return;
    const current = document.activeElement;
    const active = current instanceof HTMLElement ? items.indexOf(current) : -1;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      const next =
        active === -1
          ? step > 0
            ? 0
            : items.length - 1
          : Math.min(items.length - 1, Math.max(0, active + step));
      items[next]?.focus();
      return;
    }
    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      items[event.key === "Home" ? 0 : items.length - 1]?.focus();
      return;
    }
    if ((event.key === "Enter" || event.key === " ") && active !== -1) {
      event.preventDefault();
      const id = items[active]?.dataset.streamId;
      if (id) this.pick(id);
    }
  }

  protected onRootKeyDown(event: KeyboardEvent): void {
    if (event.key !== "Escape") return;
    if (this.preview()) return;
    if (this.menuOpen()) return;
    if (this.reply()) {
      this.reply.set(null);
      return;
    }
    if (this.pickedState.value() !== null) {
      this.pickedState.set(null);
      return;
    }
    if (this.activeAgent() !== null) this.activeAgentState.set(null);
  }

  private openMenu(query = ""): void {
    this.menuQuery.set(query);
    this.activeOption.set(0);
    this.menuOpen.set(true);
  }

  private choose(agent: StreamAgent): void {
    this.menuOpen.set(false);
    this.menuQuery.set("");
    const element = this.fieldRef()?.nativeElement;
    const caret = element?.selectionStart ?? this.text().length;
    const before = this.text().slice(0, caret);
    const after = this.text().slice(caret);
    const token = /@[^\s@]*$/.exec(before);
    const prefix = token
      ? before.replace(/@[^\s@]*$/, `@${agent.name} `)
      : `${before}${before && !/\s$/.test(before) ? " " : ""}@${agent.name} `;
    this.text.set(prefix + after);
    requestAnimationFrame(() => {
      const field = this.fieldRef()?.nativeElement;
      field?.focus();
      field?.setSelectionRange(prefix.length, prefix.length);
    });
  }

  protected onFieldInput(event: Event): void {
    const target = event.target as HTMLTextAreaElement;
    const next = target.value;
    this.text.set(next);
    const caret = target.selectionStart ?? next.length;
    const before = next.slice(0, caret);
    if (/(^|\s)@[^\s@]*$/.test(before)) {
      this.openMenu(/(^|\s)@([^\s@]*)$/.exec(before)?.[2] ?? "");
    } else if (this.menuOpen()) {
      this.menuOpen.set(false);
    }
  }

  protected onAtClick(): void {
    this.fieldRef()?.nativeElement.focus();
    this.menuQuery.set("");
    this.activeOption.set(0);
    this.menuOpen.update((open) => !open);
  }

  protected onOptionPointerDown(event: Event, agent: StreamAgent): void {
    event.preventDefault();
    this.choose(agent);
  }

  protected onUnreply(event: Event): void {
    event.stopPropagation();
    this.reply.set(null);
  }

  protected onFieldKeyDown(event: KeyboardEvent): void {
    if (this.menuShown()) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : -1;
        const length = Math.max(this.options().length, 1);
        this.activeOption.set((this.measuredOption() + step + length) % length);
        return;
      }
      if (event.key === "Home" || event.key === "End") {
        event.preventDefault();
        this.activeOption.set(event.key === "Home" ? 0 : Math.max(this.options().length - 1, 0));
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        const option = this.options()[this.measuredOption()];
        if (option) {
          event.preventDefault();
          this.choose(option);
          return;
        }
      }
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        this.menuOpen.set(false);
        return;
      }
    }
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      this.send();
      return;
    }
    if (event.key === "Escape" && this.reply()) {
      event.preventDefault();
      event.stopPropagation();
      this.reply.set(null);
    }
  }

  protected send(): void {
    const body = this.text().trim();
    const onSend = this.onSend();
    if (!body || !onSend) return;
    const named = this.named();
    onSend({
      text: body,
      to: named.length > 0 ? named : ["all"],
      ...(this.reply() ? { replyTo: this.reply()! } : {}),
    });
    this.text.set("");
    this.reply.set(null);
    this.menuOpen.set(false);
  }

  protected focusField(): void {
    this.fieldRef()?.nativeElement.focus();
  }
}
