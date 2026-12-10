import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from "@angular/core";
import { MenuContent, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "@ui-sdk/angular/menu";
import { DropdownMenu } from "@danzatsu/agent-ui-angular/dropdown-menu";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import "@danzatsu/agent-ui-core/css/run-controls/run-controls.css";

export type RunStatus = "idle" | "running" | "stopped" | "error" | "done";
export type RunMode = "chat" | "act";
export type RunPermission = "ask" | "edits" | "full";

export interface RunSteer {
  at: number;
  text: string;
}

export interface RunQueueItem {
  id: string;
  text: string;
}

export interface RunControlsProps {
  agent?: { id: string; name: string };
  prompt?: string;
  answer?: string;
  status?: RunStatus;
  steers?: RunSteer[];
  queue?: RunQueueItem[];
  mode?: RunMode;
  defaultMode?: RunMode;
  onModeChange?: (mode: RunMode) => void;
  permission?: RunPermission;
  defaultPermission?: RunPermission;
  onPermissionChange?: (permission: RunPermission) => void;
  context?: number;
  took?: number;
  onSend?: (text: string) => void;
  onSteer?: (text: string) => void;
  onQueue?: (text: string) => void;
  onUnqueue?: (id: string) => void;
  onStop?: () => void;
  onResume?: () => void;
  onRetry?: () => void;
  onDismiss?: () => void;
  placeholder?: string;
  className?: string;
}

const PERMISSIONS: Array<{ value: RunPermission; label: string; note: string }> = [
  { value: "ask", label: "Ask first", note: "Asks before every change" },
  { value: "edits", label: "Auto-edit", note: "Edits files, asks for the rest" },
  { value: "full", label: "Full access", note: "Runs commands without asking" },
];

const MODES: RunMode[] = ["chat", "act"];
const DEFAULT_AGENT = { id: "agent", name: "Agent" };
const NO_STEERS: RunSteer[] = [];
const NO_QUEUE: RunQueueItem[] = [];
const CIRC = 2 * Math.PI * 6;
const QUEUE_VISIBLE = 4;
const MARK_DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];

const ICONS = {
  queue: [
    "M18 18H6C5.05719 18 4.58579 18 4.29289 17.7071C4 17.4142 4 16.9428 4 16C4 15.0572 4 14.5858 4.29289 14.2929C4.58579 14 5.05719 14 6 14H18C18.9428 14 19.4142 14 19.7071 14.2929C20 14.5858 20 15.0572 20 16C20 16.9428 20 17.4142 19.7071 17.7071C19.4142 18 18.9428 18 18 18Z",
    "M4 10H20",
    "M4 6H20",
  ],
  cross: ["M18 6L6.00081 17.9992M17.9992 18L6 6.00085"],
  shield: [
    "M18.7088 3.49534C16.8165 2.55382 14.5009 2 12 2C9.4991 2 7.1835 2.55382 5.29116 3.49534C4.36318 3.95706 3.89919 4.18792 3.4496 4.91378C3 5.63965 3 6.34248 3 7.74814V11.2371C3 16.9205 7.54236 20.0804 10.173 21.4338C10.9067 21.8113 11.2735 22 12 22C12.7265 22 13.0933 21.8113 13.8269 21.4338C16.4576 20.0804 21 16.9205 21 11.2371L21 7.74814C21 6.34249 21 5.63966 20.5504 4.91378C20.1008 4.18791 19.6368 3.95706 18.7088 3.49534Z",
  ],
  pencil: [
    "M16.4249 4.60509L17.4149 3.6151C18.2351 2.79497 19.5648 2.79497 20.3849 3.6151C21.205 4.43524 21.205 5.76493 20.3849 6.58507L19.3949 7.57506M16.4249 4.60509L9.76558 11.2644C9.25807 11.772 8.89804 12.4078 8.72397 13.1041L8 16L10.8959 15.276C11.5922 15.102 12.228 14.7419 12.7356 14.2344L19.3949 7.57506M16.4249 4.60509L19.3949 7.57506",
    "M18.9999 13.5C18.9999 16.7875 18.9999 18.4312 18.092 19.5376C17.9258 19.7401 17.7401 19.9258 17.5375 20.092C16.4312 21 14.7874 21 11.4999 21H11C7.22876 21 5.34316 21 4.17159 19.8284C3.00003 18.6569 3 16.7712 3 13V12.5C3 9.21252 3 7.56879 3.90794 6.46244C4.07417 6.2599 4.2599 6.07417 4.46244 5.90794C5.56879 5 7.21252 5 10.5 5",
  ],
  bolt: [
    "M5.22576 11.3294L12.224 2.34651C12.7713 1.64397 13.7972 2.08124 13.7972 3.01707V9.96994C13.7972 10.5305 14.1995 10.985 14.6958 10.985H18.0996C18.8729 10.985 19.2851 12.0149 18.7742 12.6706L11.776 21.6535C11.2287 22.356 10.2028 21.9188 10.2028 20.9829V14.0301C10.2028 13.4695 9.80048 13.015 9.3042 13.015H5.90035C5.12711 13.015 4.71494 11.9851 5.22576 11.3294Z",
  ],
  chevron: ["M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9"],
  check: ["M5 14L8.5 17.5L19 6.5"],
  steer: [
    "M4 3V5.07692C4 7.07786 4 8.07833 4.14533 8.91545C4.94529 13.5235 8.90656 17.1376 13.90574 17.8674C14.8749 18 16.8068 18 19 18",
    "M17 21C17.6068 20.4102 20 18.8403 20 18C20 17.1597 17.6068 15.5898 17 15",
  ],
  send: ["M12 5.5V19", "M18 11C18 11 13.5811 5.00001 12 5C10.4188 4.99999 6 11 6 11"],
  play: [
    "M18.8906 12.846C18.5371 14.189 16.8667 15.138 13.5257 17.0361C10.296 18.8709 8.6812 19.7884 7.37983 19.4196C6.8418 19.2671 6.35159 18.9776 5.95624 18.5787C5 17.6139 5 15.7426 5 12C5 8.2574 5 6.3861 5.95624 5.42132C6.35159 5.02245 6.8418 4.73288 7.37983 4.58042C8.6812 4.21165 10.296 5.12907 13.5257 6.96393C16.8667 8.86197 18.5371 9.811 18.8906 11.154C19.0365 11.7084 19.0365 12.2916 18.8906 12.846Z",
  ],
  retry: [
    "M20.0092 2V5.13219C20.0092 5.42605 19.6418 5.55908 19.4537 5.33333C17.6226 3.2875 14.9617 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12",
  ],
  dismiss: ["M6 6l12 12M18 6 6 18"],
};

/** Angular exposes no public "is bound" flag on outputs; the emitter keeps its subscriptions here. */
function hasListeners(emitter: unknown): boolean {
  if (typeof emitter !== "object" || emitter === null || !("listeners" in emitter)) return false;
  const listeners = emitter.listeners;
  return Array.isArray(listeners) && listeners.length > 0;
}

function markCells(id: string): number[] {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  for (let turn = 0; turn < 64; turn += 1) {
    const bits = (hash >> (turn % 26)) & 63;
    const cells = [0, 1, 2].flatMap((shift) => {
      const low = (bits >> (shift * 2)) & 1;
      return [low, (bits >> (shift * 2 + 1)) & 1, low];
    });
    if (cells.filter(Boolean).length >= 5) return cells;
    hash = (hash * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1];
}

function words(text: string): number {
  if (!text) return 0;
  const Segmenter = Intl.Segmenter;
  if (typeof Segmenter !== "function") return text.trim().split(/\s+/).filter(Boolean).length;
  const segmenter = new Segmenter(undefined, { granularity: "word" });
  let count = 0;
  for (const part of segmenter.segment(text)) if (part.isWordLike) count += 1;
  return count;
}

const pad2 = (value: number): string => String(value).padStart(2, "0");

function clock(took: number): string {
  const total = Math.max(0, Math.round(took));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return hours ? `${hours}:${pad2(minutes)}:${pad2(total % 60)}` : `${minutes}:${pad2(total % 60)}`;
}

interface AnswerPart {
  key: string;
  text?: string;
  steer?: { text: string };
}

/** Splits the answer where steering notes landed, so each note reads inline. */
function answerParts(answer: string, steers: RunSteer[]): AnswerPart[] {
  const parts: AnswerPart[] = [];
  let cursor = 0;
  const ordered = [...steers]
    .filter((note) => note.at <= answer.length)
    .toSorted((left, right) => left.at - right.at);
  for (const [index, note] of ordered.entries()) {
    const at = Math.max(cursor, Math.min(note.at, answer.length));
    if (at > cursor) parts.push({ key: `text-${index}-${cursor}`, text: answer.slice(cursor, at) });
    parts.push({ key: `steer-${index}-${at}`, steer: { text: note.text } });
    cursor = at;
  }
  if (cursor < answer.length) parts.push({ key: `tail-${cursor}`, text: answer.slice(cursor) });
  return parts;
}

let nextRunId = 0;

@Component({
  selector: "dz-run-controls",
  imports: [DropdownMenu, MenuTrigger, MenuContent, MenuRadioGroup, MenuRadioItem],
  styles: [":where(:host) { display: contents; }", ".ui-rclc__part { display: contents; }"],
  template: `
    <section
      [attr.class]="rootClass()"
      [attr.data-status]="status()"
      [attr.aria-label]="agent().name + ' run'"
      (keydown)="onCardKey($event)"
    >
      <div
        #log
        class="ui-rclc__log"
        tabindex="0"
        role="region"
        aria-label="Conversation"
        (scroll)="onLogScroll()"
      >
        @if (prompt()) {
          <div class="ui-rclc__turn">
            <p class="ui-rclc__you">{{ prompt() }}</p>
            <div class="ui-rclc__agent">
              <span
                class="ui-rclc__mark"
                [attr.data-busy]="running() ? '' : null"
                aria-hidden="true"
              >
                @for (cell of markDots(); track $index; let i = $index) {
                  <i
                    [attr.data-on]="cell ? '' : null"
                    [attr.style]="'animation-delay: ' + markDelays[i] + 'ms'"
                  ></i>
                }
              </span>
              <span class="ui-rclc__name" [attr.title]="agent().name">{{ agent().name }}</span>
              <span
                class="ui-rclc__state"
                [attr.data-tone]="status() === 'error' ? 'alert' : null"
                >{{ stateLabel() }}</span
              >
            </div>
            <div class="ui-rclc__answer" [attr.data-empty]="answer() ? null : ''">
              @if (answer()) {
                @for (part of answerParts(); track part.key) {
                  @if (part.steer) {
                    <span class="ui-rclc__steer" [attr.title]="'You steered: ' + part.steer.text">
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.5"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        aria-hidden="true"
                      >
                        @for (d of iconPaths("steer"); track $index) {
                          <path [attr.d]="d" />
                        }
                      </svg>
                      <span>{{ part.steer.text }}</span>
                    </span>
                  } @else {
                    <span class="ui-rclc__part">{{ part.text }}</span>
                  }
                }
              } @else if (waiting()) {
                <span class="ui-rclc__dots" aria-hidden="true">
                  <i></i>
                  <i></i>
                  <i></i>
                </span>
              }
              @if (running() && answer()) {
                <span class="ui-rclc__caret" aria-hidden="true"></span>
              }
              @if ((status() === "stopped" || status() === "error") && answer()) {
                <span
                  class="ui-rclc__cut"
                  [attr.data-tone]="status() === 'error' ? 'alert' : null"
                  aria-hidden="true"
                ></span>
              }
            </div>
            <div class="ui-rclc__after">
              @if (running()) {
                <span class="ui-rclc__note" data-keys="">
                  <kbd>Esc</kbd>
                  to stop
                </span>
              } @else if (note() !== undefined) {
                <span class="ui-rclc__note">{{ note() }}</span>
              }
              @if (status() === "stopped" || status() === "error" || status() === "done") {
                <div class="ui-rclc__acts">
                  @if (status() === "stopped" || status() === "error") {
                    <button
                      type="button"
                      class="ui-rclc__act"
                      data-main=""
                      (click)="onResume.emit()"
                    >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.5"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        aria-hidden="true"
                      >
                        @for (d of iconPaths("play"); track $index) {
                          <path [attr.d]="d" />
                        }
                      </svg>
                      Resume
                    </button>
                  }
                  <button type="button" class="ui-rclc__act" (click)="onRetry.emit()">
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.5"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      @for (d of iconPaths("retry"); track $index) {
                        <path [attr.d]="d" />
                      }
                    </svg>
                    Retry
                  </button>
                  @if (status() === "stopped" || status() === "error") {
                    <button type="button" class="ui-rclc__act" (click)="onDismiss.emit()">
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.5"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        aria-hidden="true"
                      >
                        @for (d of iconPaths("dismiss"); track $index) {
                          <path [attr.d]="d" />
                        }
                      </svg>
                      Dismiss
                    </button>
                  }
                </div>
              }
            </div>
          </div>
        } @else {
          <div class="ui-rclc__empty">
            <span class="ui-rclc__mark" aria-hidden="true">
              @for (cell of markDots(); track $index; let i = $index) {
                <i
                  [attr.data-on]="cell ? '' : null"
                  [attr.style]="'animation-delay: ' + markDelays[i] + 'ms'"
                ></i>
              }
            </span>
            <p>Ask {{ agent().name }} anything – steer it or stop it while it works.</p>
          </div>
        }
      </div>

      <div class="ui-rclc__composer">
        @if (queue().length > 0) {
          <ul
            class="ui-rclc__queue"
            aria-label="Queued messages"
            [attr.data-more]="queue().length > queueVisible ? '' : null"
          >
            @for (item of queue(); track item.id; let i = $index) {
              <li class="ui-rclc__queued">
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  @for (d of iconPaths("queue"); track $index) {
                    <path [attr.d]="d" />
                  }
                </svg>
                <span class="ui-rclc__queued-text" [attr.title]="item.text">{{ item.text }}</span>
                <span class="ui-rclc__queued-n">{{ i === 0 ? "Next" : "#" + (i + 1) }}</span>
                <button
                  type="button"
                  class="ui-rclc__icon"
                  [attr.aria-label]="'Remove “' + item.text + '” from the queue'"
                  (click)="onUnqueue.emit(item.id)"
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    @for (d of iconPaths("cross"); track $index) {
                      <path [attr.d]="d" />
                    }
                  </svg>
                </button>
              </li>
            }
          </ul>
        }
        <div class="ui-rclc__write" (click)="focusField()">
          <textarea
            #field
            class="ui-rclc__field"
            rows="2"
            [value]="text()"
            [attr.placeholder]="placeholderText()"
            [attr.aria-label]="running() ? 'Steer or queue a message' : 'Message'"
            [attr.aria-describedby]="keysId"
            (input)="text.set($any($event.target).value)"
            (keydown)="onFieldKey($event)"
          ></textarea>
          <span [attr.id]="keysId" class="ui-rclc__sr">
            {{
              running()
                ? "Enter steers the agent now, Option Enter queues the message, Escape stops the run"
                : "Enter sends, Shift Enter adds a line"
            }}
          </span>
          <div class="ui-rclc__tools">
            <div class="ui-rclc__left">
              <div
                class="ui-rclc__mode"
                role="radiogroup"
                aria-label="Mode"
                tabindex="-1"
                (keydown)="onModeKey($event)"
              >
                @for (value of modes; track value) {
                  <button
                    type="button"
                    role="radio"
                    [attr.data-mode]="value"
                    [attr.aria-checked]="currentMode() === value"
                    [attr.tabindex]="currentMode() === value ? 0 : -1"
                    (click)="onModeClick(value, $event)"
                  >
                    {{ value === "chat" ? "Chat" : "Act" }}
                  </button>
                }
              </div>
              <div
                class="ui-rclc__perm-wrap"
                role="presentation"
                #permWrap
                (click)="stopPropagation($event)"
              >
                <dz-dropdown-menu [open]="menuOpen()" (onOpenChange)="onMenuOpenChange($event)">
                  <button
                    uiMenuTrigger
                    type="button"
                    class="ui-rclc__perm"
                    [attr.aria-label]="'Permissions: ' + permissionMeta().label"
                    [attr.title]="
                      currentMode() === 'chat'
                        ? 'Chat only answers – it never changes anything'
                        : permissionMeta().note
                    "
                    [attr.data-tone]="currentPermission() === 'full' ? 'alert' : null"
                    [disabled]="currentMode() === 'chat'"
                    [attr.disabled]="currentMode() === 'chat' ? '' : null"
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.5"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      @for (d of currentPermissionPaths(); track $index) {
                        <path [attr.d]="d" />
                      }
                    </svg>
                    <span class="ui-rclc__perm-label">{{ permissionMeta().label }}</span>
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.5"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      @for (d of iconPaths("chevron"); track $index) {
                        <path [attr.d]="d" />
                      }
                    </svg>
                  </button>
                  <div
                    *uiMenuContent="{
                      side: 'top',
                      align: 'start',
                      sideOffset: 6,
                      container: permContainer(),
                    }"
                    class="ui-rclc__menu"
                    aria-label="What the agent may do"
                  >
                    <div
                      uiMenuRadioGroup
                      [value]="currentPermission()"
                      (valueChange)="onPermissionValue($event)"
                    >
                      @for (option of permissions; track option.value) {
                        <button
                          uiMenuRadioItem
                          type="button"
                          [value]="option.value"
                          [closeOnSelect]="true"
                          class="ui-rclc__item"
                          [attr.data-tone]="option.value === 'full' ? 'alert' : null"
                        >
                          <span class="ui-rclc__item-icon">
                            <svg
                              width="16"
                              height="16"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              stroke-width="1.5"
                              stroke-linecap="round"
                              stroke-linejoin="round"
                              aria-hidden="true"
                            >
                              @for (d of permissionPaths(option.value); track $index) {
                                <path [attr.d]="d" />
                              }
                            </svg>
                          </span>
                          <span class="ui-rclc__item-text">
                            <span>{{ option.label }}</span>
                            <span>{{ option.note }}</span>
                          </span>
                          <span class="ui-rclc__item-check">
                            @if (currentPermission() === option.value) {
                              <svg
                                width="14"
                                height="14"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="1.5"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                aria-hidden="true"
                              >
                                @for (d of iconPaths("check"); track $index) {
                                  <path [attr.d]="d" />
                                }
                              </svg>
                            }
                          </span>
                        </button>
                      }
                    </div>
                  </div>
                </dz-dropdown-menu>
              </div>
            </div>
            <div class="ui-rclc__right">
              @if (share() !== undefined) {
                <span
                  class="ui-rclc__ctx"
                  [attr.data-high]="high() ? '' : null"
                  [attr.title]="percent() + '% of the context window in use'"
                >
                  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                    <circle class="ui-rclc__ctx-track" cx="8" cy="8" r="6" />
                    <circle
                      class="ui-rclc__ctx-fill"
                      cx="8"
                      cy="8"
                      r="6"
                      [attr.stroke-dasharray]="dashArray()"
                      transform="rotate(-90 8 8)"
                    />
                  </svg>
                  <span>{{ percent() }}%</span>
                  <span class="ui-rclc__sr"> of the context in use</span>
                </span>
              }
              @if (running() && trimmed()) {
                <button
                  type="button"
                  class="ui-rclc__btn"
                  title="Queue for when the run is done (⌥ Enter)"
                  (click)="submitFrom('queue', $event)"
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    @for (d of iconPaths("queue"); track $index) {
                      <path [attr.d]="d" />
                    }
                  </svg>
                  Queue
                </button>
                <button
                  type="button"
                  class="ui-rclc__btn"
                  data-solid=""
                  title="Steer the agent now (Enter)"
                  (click)="submitFrom('steer', $event)"
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    @for (d of iconPaths("steer"); track $index) {
                      <path [attr.d]="d" />
                    }
                  </svg>
                  Steer
                </button>
              }
              @if (running()) {
                <button
                  type="button"
                  class="ui-rclc__round"
                  data-stop=""
                  aria-label="Stop the run (Esc)"
                  title="Stop (Esc)"
                  (click)="onStopClick($event)"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="6" y="6" width="12" height="12" rx="3" fill="currentColor" />
                  </svg>
                </button>
              } @else {
                <button
                  type="button"
                  class="ui-rclc__round"
                  aria-label="Send (Enter)"
                  title="Send (Enter)"
                  [disabled]="!trimmed()"
                  (click)="onSendClick($event)"
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    @for (d of iconPaths("send"); track $index) {
                      <path [attr.d]="d" />
                    }
                  </svg>
                </button>
              }
            </div>
          </div>
        </div>
      </div>

      <p class="ui-rclc__sr" role="status" aria-live="polite">{{ announce() }}</p>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RunControls {
  readonly agent = input<{ id: string; name: string }>(DEFAULT_AGENT);
  readonly prompt = input<string>();
  readonly answer = input("");
  readonly status = input<RunStatus>("idle");
  readonly steers = input<RunSteer[]>(NO_STEERS);
  readonly queue = input<RunQueueItem[]>(NO_QUEUE);
  readonly mode = input<RunMode>();
  readonly defaultMode = input<RunMode>("act");
  readonly permission = input<RunPermission>();
  readonly defaultPermission = input<RunPermission>("ask");
  readonly context = input<number>();
  readonly took = input<number>();
  readonly placeholder = input<string>();
  readonly className = input("");

  readonly onModeChange = output<RunMode>();
  readonly onPermissionChange = output<RunPermission>();
  readonly onSend = output<string>();
  readonly onSteer = output<string>();
  readonly onQueue = output<string>();
  readonly onUnqueue = output<string>();
  readonly onStop = output<void>();
  readonly onResume = output<void>();
  readonly onRetry = output<void>();
  readonly onDismiss = output<void>();

  protected readonly modes = MODES;
  protected readonly permissions = PERMISSIONS;
  protected readonly queueVisible = QUEUE_VISIBLE;
  protected readonly markDelays = MARK_DELAYS;
  protected readonly id = `dz-rclc-${nextRunId++}`;
  protected readonly keysId = `${this.id}-keys`;
  protected readonly text = signal("");
  protected readonly menuOpen = signal(false);
  protected readonly markDots = computed(() => markCells(this.agent().id));

  private readonly log = viewChild<ElementRef<HTMLElement>>("log");
  private readonly field = viewChild<ElementRef<HTMLTextAreaElement>>("field");
  private readonly permWrap = viewChild<ElementRef<HTMLDivElement>>("permWrap");
  private stick = true;

  private readonly modeState = useChange<RunMode>(
    () => this.mode(),
    () => this.defaultMode(),
    (next) => this.onModeChange.emit(next),
  );
  private readonly permissionState = useChange<RunPermission>(
    () => this.permission(),
    () => this.defaultPermission(),
    (next) => this.onPermissionChange.emit(next),
  );

  protected readonly currentMode = this.modeState.value;
  protected readonly currentPermission = this.permissionState.value;

  protected readonly running = computed(() => this.status() === "running");
  protected readonly trimmed = computed(() => this.text().trim());
  protected readonly waiting = computed(() => this.running() && !this.answer());
  protected readonly permissionMeta = computed(
    () => PERMISSIONS.find((item) => item.value === this.currentPermission()) ?? PERMISSIONS[0]!,
  );
  protected readonly share = computed(() => {
    const value = this.context();
    return value === undefined ? undefined : Math.max(0, Math.min(1, value));
  });
  protected readonly percent = computed(() => {
    const share = this.share();
    return share === undefined ? undefined : Math.round(share * 100);
  });
  protected readonly high = computed(() => {
    const share = this.share();
    return share !== undefined && share >= 0.8;
  });
  protected readonly queued = computed(() => this.queue().length > 0);
  protected readonly counted = computed(() => words(this.answer()));
  protected readonly steered = computed(
    () => this.steers().filter((note) => note.at <= this.answer().length).length > 0,
  );

  protected readonly stateLabel = computed(() => {
    if (this.running()) {
      if (!this.answer()) return "Thinking";
      return this.steered() ? "Writing · steered" : "Writing";
    }
    if (this.status() === "stopped") return "Stopped";
    if (this.status() === "error") return "Connection lost";
    if (this.status() === "done") return "Done";
    return "";
  });

  protected readonly note = computed(() => {
    if (this.running()) return undefined;
    if (this.status() === "stopped" || this.status() === "error") {
      const counted = this.counted();
      if (counted === 0) return "Stopped before it answered";
      if (this.status() === "error") return "Stopped mid-answer";
      return `Stopped at ${counted} ${counted === 1 ? "word" : "words"}`;
    }
    if (this.status() === "done") {
      const took = this.took();
      return took === undefined ? "Done" : `Done in ${clock(took)}`;
    }
    return undefined;
  });

  protected readonly announce = computed(() => {
    const label = this.stateLabel();
    return [
      label ? `${this.agent().name}: ${label}` : "",
      this.queued() ? `, ${this.queue().length} queued` : "",
    ].join("");
  });

  protected readonly answerParts = computed(() => answerParts(this.answer(), this.steers()));
  protected readonly placeholderText = computed(
    () =>
      this.placeholder() ??
      (this.running() ? "Steer the agent, or queue what's next…" : "Ask the agent…"),
  );
  protected readonly dashArray = computed(() => {
    const share = this.share() ?? 0;
    return `${share * CIRC} ${CIRC}`;
  });
  protected readonly permContainer = computed(() => this.permWrap()?.nativeElement);

  protected readonly currentPermissionPaths = computed(
    () =>
      ICONS[
        this.currentPermission() === "ask"
          ? "shield"
          : this.currentPermission() === "edits"
            ? "pencil"
            : "bolt"
      ],
  );

  constructor() {
    effect(() => {
      this.prompt();
      this.stick = true;
    });

    afterRenderEffect(() => {
      void this.answer();
      void this.steers();
      void this.status();
      void this.prompt();
      if (!this.stick) return;
      const log = this.log()?.nativeElement;
      if (log) log.scrollTop = log.scrollHeight;
    });
  }

  protected readonly rootClass = computed(() => cn("ui-rclc", this.className()));

  /** The menu's own Escape handler runs first and closes it synchronously. */
  private skipEscape = false;

  protected onMenuOpenChange(open: boolean): void {
    this.menuOpen.set(open);
    if (!open) {
      this.skipEscape = true;
      queueMicrotask(() => {
        this.skipEscape = false;
      });
    }
  }

  protected iconPaths(name: keyof typeof ICONS): readonly string[] {
    return ICONS[name];
  }

  protected permissionPaths(value: RunPermission): readonly string[] {
    return ICONS[value === "ask" ? "shield" : value === "edits" ? "pencil" : "bolt"];
  }

  protected onLogScroll(): void {
    const log = this.log()?.nativeElement;
    if (!log) return;
    this.stick = log.scrollHeight - log.scrollTop - log.clientHeight < 24;
  }

  protected focusField(): void {
    this.field()?.nativeElement.focus();
  }

  private submit(kind: "send" | "steer" | "queue"): void {
    const value = this.text().trim();
    if (!value) return;
    if (kind === "queue") this.onQueue.emit(value);
    else if (kind === "steer") this.onSteer.emit(value);
    else this.onSend.emit(value);
    this.text.set("");
    this.field()?.nativeElement.focus();
  }

  protected onFieldKey(event: KeyboardEvent): void {
    if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    if (!this.running()) this.submit("send");
    else if (event.altKey) this.submit("queue");
    else this.submit("steer");
  }

  protected onCardKey(event: KeyboardEvent): void {
    if (event.key !== "Escape" || this.menuOpen() || this.skipEscape) return;
    if (this.running() && hasListeners(this.onStop)) {
      event.preventDefault();
      this.onStop.emit();
    }
  }

  protected onModeKey(event: KeyboardEvent): void {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const next: RunMode = this.currentMode() === "chat" ? "act" : "chat";
    this.modeState.set(next);
    (event.currentTarget as HTMLElement)
      .querySelector<HTMLButtonElement>(`[data-mode="${next}"]`)
      ?.focus();
  }

  protected onModeClick(value: RunMode, event: Event): void {
    event.stopPropagation();
    this.modeState.set(value);
  }

  protected onPermissionValue(value: string): void {
    if (value === "ask" || value === "edits" || value === "full") {
      this.permissionState.set(value);
    }
  }

  protected stopPropagation(event: Event): void {
    event.stopPropagation();
  }

  protected submitFrom(kind: "queue" | "steer", event: Event): void {
    event.stopPropagation();
    this.submit(kind);
  }

  protected onStopClick(event: Event): void {
    event.stopPropagation();
    this.onStop.emit();
  }

  protected onSendClick(event: Event): void {
    event.stopPropagation();
    this.submit("send");
  }
}
