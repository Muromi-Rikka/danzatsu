import {
  For,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  untrack,
  type Accessor,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import "@danzatsu/agent-ui-core/css/run-controls/run-controls.css";
import { Button } from "@danzatsu/agent-ui-solid/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@danzatsu/agent-ui-solid/dropdown-menu";
import { Textarea } from "@danzatsu/agent-ui-solid/textarea";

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

const DEFAULT_AGENT = { id: "agent", name: "Agent" };
const NO_STEERS: RunSteer[] = [];
const NO_QUEUE: RunQueueItem[] = [];
const CIRC = 2 * Math.PI * 6;
const QUEUE_VISIBLE = 4;
const MARK_DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];
const MARK_SLOTS = MARK_DELAYS.map((delay, index) => ({ delay, key: `mark-${index}` }));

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

const pad2 = (value: number) => String(value).padStart(2, "0");

function clock(took: number): string {
  const total = Math.max(0, Math.round(took));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return hours ? `${hours}:${pad2(minutes)}:${pad2(total % 60)}` : `${minutes}:${pad2(total % 60)}`;
}

function queueRank(index: number): string {
  return index === 0 ? "Next" : `#${index + 1}`;
}

interface AnswerPart {
  key: string;
  steer: boolean;
  text: string;
}

/**
 * A text part is a bare text node in both frameworks: the component returns a
 * reactive memo, so the node updates as the answer grows instead of only the
 * steer chips keeping identity.
 */
function AnswerText(props: { part: Accessor<AnswerPart> }): JSX.Element {
  return <>{props.part().text}</>;
}

/**
 * The answer split into stable, keyed parts. Text parts are keyed by their start
 * offset and steer chips by their slot, so a typing tick only changes text
 * content: the chip keeps its DOM node and its drop animation keeps running.
 */
function answerParts(answer: string, steers: RunSteer[]): AnswerPart[] {
  const parts: AnswerPart[] = [];
  let cursor = 0;
  const ordered = [...steers]
    .filter((note) => note.at <= answer.length)
    .toSorted((left, right) => left.at - right.at);
  let slot = 0;
  for (const note of ordered) {
    const at = Math.max(cursor, Math.min(note.at, answer.length));
    if (at > cursor) {
      parts.push({ key: `text-${cursor}`, steer: false, text: answer.slice(cursor, at) });
    }
    parts.push({ key: `steer-${slot}-${at}`, steer: true, text: note.text });
    cursor = at;
    slot += 1;
  }
  if (cursor < answer.length) {
    parts.push({ key: `text-${cursor}`, steer: false, text: answer.slice(cursor) });
  }
  return parts;
}

function QueueIcon() {
  return (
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
      <path d="M18 18H6C5.05719 18 4.58579 18 4.29289 17.7071C4 17.4142 4 16.9428 4 16C4 15.0572 4 14.5858 4.29289 14.2929C4.58579 14 5.05719 14 6 14H18C18.9428 14 19.4142 14 19.7071 14.2929C20 14.5858 20 15.0572 20 16C20 16.9428 20 17.4142 19.7071 17.7071C19.4142 18 18.9428 18 18 18Z" />
      <path d="M4 10H20" />
      <path d="M4 6H20" />
    </svg>
  );
}

function CrossIcon() {
  return (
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
      <path d="M18 6L6.00081 17.9992M17.9992 18L6 6.00085" />
    </svg>
  );
}

function ShieldIcon() {
  return (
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
      <path d="M18.7088 3.49534C16.8165 2.55382 14.5009 2 12 2C9.4991 2 7.1835 2.55382 5.29116 3.49534C4.36318 3.95706 3.89919 4.18792 3.4496 4.91378C3 5.63965 3 6.34248 3 7.74814V11.2371C3 16.9205 7.54236 20.0804 10.173 21.4338C10.9067 21.8113 11.2735 22 12 22C12.7265 22 13.0933 21.8113 13.8269 21.4338C16.4576 20.0804 21 16.9205 21 11.2371L21 7.74814C21 6.34249 21 5.63966 20.5504 4.91378C20.1008 4.18791 19.6368 3.95706 18.7088 3.49534Z" />
    </svg>
  );
}

function PencilIcon() {
  return (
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
      <path d="M16.4249 4.60509L17.4149 3.6151C18.2351 2.79497 19.5648 2.79497 20.3849 3.6151C21.205 4.43524 21.205 5.76493 20.3849 6.58507L19.3949 7.57506M16.4249 4.60509L9.76558 11.2644C9.25807 11.772 8.89804 12.4078 8.72397 13.1041L8 16L10.8959 15.276C11.5922 15.102 12.228 14.7419 12.7356 14.2344L19.3949 7.57506M16.4249 4.60509L19.3949 7.57506" />
      <path d="M18.9999 13.5C18.9999 16.7875 18.9999 18.4312 18.092 19.5376C17.9258 19.7401 17.7401 19.9258 17.5375 20.092C16.4312 21 14.7874 21 11.4999 21H11C7.22876 21 5.34316 21 4.17159 19.8284C3.00003 18.6569 3 16.7712 3 13V12.5C3 9.21252 3 7.56879 3.90794 6.46244C4.07417 6.2599 4.2599 6.07417 4.46244 5.90794C5.56879 5 7.21252 5 10.5 5" />
    </svg>
  );
}

function BoltIcon() {
  return (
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
      <path d="M5.22576 11.3294L12.224 2.34651C12.7713 1.64397 13.7972 2.08124 13.7972 3.01707V9.96994C13.7972 10.5305 14.1995 10.985 14.6958 10.985H18.0996C18.8729 10.985 19.2851 12.0149 18.7742 12.6706L11.776 21.6535C11.2287 22.356 10.2028 21.9188 10.2028 20.9829V14.0301C10.2028 13.4695 9.80048 13.015 9.3042 13.015H5.90035C5.12711 13.015 4.71494 11.9851 5.22576 11.3294Z" />
    </svg>
  );
}

function ChevronIcon() {
  return (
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
      <path d="M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9" />
    </svg>
  );
}

function CheckIcon() {
  return (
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
      <path d="M5 14L8.5 17.5L19 6.5" />
    </svg>
  );
}

function SteerIcon() {
  return (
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
      <path d="M4 3V5.07692C4 7.07786 4 8.07833 4.14533 8.91545C4.94529 13.5235 8.90656 17.1376 13.90574 17.8674C14.8749 18 16.8068 18 19 18" />
      <path d="M17 21C17.6068 20.4102 20 18.8403 20 18C20 17.1597 17.6068 15.5898 17 15" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="3" fill="currentColor" />
    </svg>
  );
}

function SendIcon() {
  return (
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
      <path d="M12 5.5V19" />
      <path d="M18 11C18 11 13.5811 5.00001 12 5C10.4188 4.99999 6 11 6 11" />
    </svg>
  );
}

function PlayIcon() {
  return (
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
      <path d="M18.8906 12.846C18.5371 14.189 16.8667 15.138 13.5257 17.0361C10.296 18.8709 8.6812 19.7884 7.37983 19.4196C6.8418 19.2671 6.35159 18.9776 5.95624 18.5787C5 17.6139 5 15.7426 5 12C5 8.2574 5 6.3861 5.95624 5.42132C6.35159 5.02245 6.8418 4.73288 7.37983 4.58042C8.6812 4.21165 10.296 5.12907 13.5257 6.96393C16.8667 8.86197 18.5371 9.811 18.8906 11.154C19.0365 11.7084 19.0365 12.2916 18.8906 12.846Z" />
    </svg>
  );
}

function RetryIcon() {
  return (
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
      <path d="M20.0092 2V5.13219C20.0092 5.42605 19.6418 5.55908 19.4537 5.33333C17.6226 3.2875 14.9617 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12" />
    </svg>
  );
}

function DismissIcon() {
  return (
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
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

function Mark(props: { id: string; busy?: boolean }) {
  const cells = createMemo(() => markCells(props.id));
  return (
    <span class="ui-rclc__mark" data-busy={props.busy ? "" : undefined} aria-hidden="true">
      <For each={MARK_SLOTS}>
        {(slot, index) => (
          <i
            data-on={cells()[index()] ? "" : undefined}
            style={{ "animation-delay": `${slot.delay}ms` }}
          />
        )}
      </For>
    </span>
  );
}

export function RunControls(props: RunControlsProps): JSX.Element {
  const status = (): RunStatus => (props.status === undefined ? "idle" : props.status);
  const answer = (): string => (props.answer === undefined ? "" : props.answer);
  const steers = (): RunSteer[] => (props.steers === undefined ? NO_STEERS : props.steers);
  const queue = (): RunQueueItem[] => (props.queue === undefined ? NO_QUEUE : props.queue);
  const agent = () => (props.agent === undefined ? DEFAULT_AGENT : props.agent);

  const [currentMode, setMode] = useChange<RunMode>(
    () => props.mode,
    untrack(() => (props.defaultMode === undefined ? "act" : props.defaultMode)),
    (next) => props.onModeChange?.(next),
  );
  const [currentPermission, setPermission] = useChange<RunPermission>(
    () => props.permission,
    untrack(() => (props.defaultPermission === undefined ? "ask" : props.defaultPermission)),
    (next) => props.onPermissionChange?.(next),
  );
  const [text, setText] = createSignal("");
  const [menuOpen, setMenuOpen] = createSignal(false);
  let logRef: HTMLDivElement | undefined;
  let stick = true;
  let fieldRef: HTMLTextAreaElement | undefined;
  let permRef: HTMLDivElement | undefined;
  const id = createUniqueId().replace(/[^a-zA-Z0-9_-]/g, "");
  const keysId = `${id}-keys`;

  const running = (): boolean => status() === "running";
  const trimmed = (): string => text().trim();
  const waiting = (): boolean => running() && !answer();
  const permissionMeta = () =>
    PERMISSIONS.find((item) => item.value === currentPermission()) ?? PERMISSIONS[0]!;
  const share = (): number | undefined =>
    props.context === undefined ? undefined : Math.max(0, Math.min(1, props.context));
  const percent = (): number | undefined =>
    share() === undefined ? undefined : Math.round(share()! * 100);
  const high = (): boolean => share() !== undefined && share()! >= 0.8;
  const queued = (): boolean => queue().length > 0;
  const counted = createMemo(() => words(answer()));
  const steered = (): boolean => steers().filter((note) => note.at <= answer().length).length > 0;

  const stateLabel = (): string => {
    if (running()) {
      if (answer()) return steered() ? "Writing · steered" : "Writing";
      return "Thinking";
    }
    if (status() === "stopped") return "Stopped";
    if (status() === "error") return "Connection lost";
    if (status() === "done") return "Done";
    return "";
  };

  const note = (): string | undefined => {
    if (running()) return undefined;
    if (status() === "stopped" || status() === "error") {
      if (counted() === 0) return "Stopped before it answered";
      if (status() === "error") return "Stopped mid-answer";
      return `Stopped at ${counted()} ${counted() === 1 ? "word" : "words"}`;
    }
    if (status() === "done") {
      return props.took === undefined ? "Done" : `Done in ${clock(props.took)}`;
    }
    return undefined;
  };

  const announce = (): string =>
    [
      stateLabel() ? `${agent().name}: ${stateLabel()}` : "",
      queued() ? `, ${queue().length} queued` : "",
    ].join("");

  // Follow the newest line only while the reader is already at the bottom; scrolling up
  // hands control back to them until the prompt changes.
  createEffect(
    () => [answer(), steers().length, status(), props.prompt] as const,
    () => {
      const log = logRef;
      if (!log || !stick) return;
      log.scrollTop = log.scrollHeight;
    },
  );

  createEffect(
    () => [props.prompt] as const,
    () => {
      stick = true;
    },
  );

  function onLogScroll() {
    const log = logRef;
    if (!log) return;
    stick = log.scrollHeight - log.scrollTop - log.clientHeight < 24;
  }

  function submit(kind: "send" | "steer" | "queue") {
    const value = (fieldRef?.value ?? text()).trim();
    if (!value) return;
    if (kind === "queue") props.onQueue?.(value);
    else if (kind === "steer") props.onSteer?.(value);
    else props.onSend?.(value);
    setText(() => "");
    fieldRef?.focus();
  }

  function onFieldKey(event: KeyboardEvent & { currentTarget: HTMLTextAreaElement }) {
    if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    if (!running()) submit("send");
    else if (event.altKey) submit("queue");
    else submit("steer");
  }

  function onCardKey(event: KeyboardEvent & { currentTarget: HTMLElement }) {
    if (event.key !== "Escape" || menuOpen()) return;
    if (running() && props.onStop) {
      event.preventDefault();
      props.onStop();
    }
  }

  function onModeKey(event: KeyboardEvent & { currentTarget: HTMLDivElement }) {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const next: RunMode = currentMode() === "chat" ? "act" : "chat";
    setMode(next);
    event.currentTarget.querySelector<HTMLButtonElement>(`[data-mode="${next}"]`)?.focus();
  }

  return (
    <section
      class={cn("ui-rclc", props.className)}
      data-status={status()}
      aria-label={`${agent().name} run`}
      onKeyDown={onCardKey}
    >
      <div
        class="ui-rclc__log"
        tabindex={0}
        role="region"
        aria-label="Conversation"
        ref={(node) => {
          logRef = node;
        }}
        onScroll={onLogScroll}
      >
        {props.prompt ? (
          <div class="ui-rclc__turn">
            {props.prompt !== undefined && <p class="ui-rclc__you">{props.prompt}</p>}
            <div class="ui-rclc__agent">
              <Mark id={agent().id} busy={running()} />
              <span class="ui-rclc__name" title={agent().name}>
                {agent().name}
              </span>
              <span class="ui-rclc__state" data-tone={status() === "error" ? "alert" : undefined}>
                {stateLabel()}
              </span>
            </div>
            <div class="ui-rclc__answer" data-empty={answer() ? undefined : ""}>
              {answer() ? (
                <For each={answerParts(answer(), steers())} keyed={(part) => part.key}>
                  {(part) =>
                    part().steer ? (
                      <span class="ui-rclc__steer" title={`You steered: ${part().text}`}>
                        <SteerIcon />
                        <span>{part().text}</span>
                      </span>
                    ) : (
                      <AnswerText part={part} />
                    )
                  }
                </For>
              ) : waiting() ? (
                <span class="ui-rclc__dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
              ) : null}
              {running() && answer() && <span class="ui-rclc__caret" aria-hidden="true" />}
              {(status() === "stopped" || status() === "error") && answer() && (
                <span
                  class="ui-rclc__cut"
                  data-tone={status() === "error" ? "alert" : undefined}
                  aria-hidden="true"
                />
              )}
            </div>
            <div class="ui-rclc__after">
              {running() ? (
                <span class="ui-rclc__note" data-keys="">
                  <kbd>Esc</kbd>
                  {" to stop"}
                </span>
              ) : note() !== undefined ? (
                <span class="ui-rclc__note">{note()}</span>
              ) : null}
              {(status() === "stopped" || status() === "error" || status() === "done") && (
                <div class="ui-rclc__acts">
                  {(status() === "stopped" || status() === "error") && (
                    <Button
                      unstyled
                      type="button"
                      class="ui-rclc__act"
                      data-main=""
                      onClick={() => props.onResume?.()}
                    >
                      <PlayIcon />
                      Resume
                    </Button>
                  )}
                  <Button
                    unstyled
                    type="button"
                    class="ui-rclc__act"
                    onClick={() => props.onRetry?.()}
                  >
                    <RetryIcon />
                    Retry
                  </Button>
                  {(status() === "stopped" || status() === "error") && (
                    <Button
                      unstyled
                      type="button"
                      class="ui-rclc__act"
                      onClick={() => props.onDismiss?.()}
                    >
                      <DismissIcon />
                      Dismiss
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div class="ui-rclc__empty">
            <Mark id={agent().id} />
            <p>Ask {agent().name} anything – steer it or stop it while it works.</p>
          </div>
        )}
      </div>

      <div class="ui-rclc__composer">
        {queued() && (
          <ul
            class="ui-rclc__queue"
            aria-label="Queued messages"
            data-more={queue().length > QUEUE_VISIBLE ? "" : undefined}
          >
            <For each={queue()} keyed={(item) => item.id}>
              {(item, index) => (
                <li class="ui-rclc__queued">
                  <QueueIcon />
                  <span class="ui-rclc__queued-text" title={item().text}>
                    {item().text}
                  </span>
                  <span class="ui-rclc__queued-n">{queueRank(index())}</span>
                  <Button
                    unstyled
                    type="button"
                    class="ui-rclc__icon"
                    aria-label={`Remove “${item().text}” from the queue`}
                    onClick={() => props.onUnqueue?.(item().id)}
                  >
                    <CrossIcon />
                  </Button>
                </li>
              )}
            </For>
          </ul>
        )}
        {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events -- the field and its controls own every key event */}
        <div class="ui-rclc__write" onClick={() => fieldRef?.focus()}>
          <Textarea
            unstyled
            ref={(node) => {
              fieldRef = node;
            }}
            class="ui-rclc__field"
            rows={2}
            value={text()}
            placeholder={
              props.placeholder ??
              (running() ? "Steer the agent, or queue what's next…" : "Ask the agent…")
            }
            aria-label={running() ? "Steer or queue a message" : "Message"}
            aria-describedby={keysId}
            onInput={(event) => setText(() => event.currentTarget.value)}
            onKeyDown={onFieldKey}
          />
          <span id={keysId} class="ui-rclc__sr">
            {running()
              ? "Enter steers the agent now, Option Enter queues the message, Escape stops the run"
              : "Enter sends, Shift Enter adds a line"}
          </span>
          <div class="ui-rclc__tools">
            <div class="ui-rclc__left">
              <div
                class="ui-rclc__mode"
                role="radiogroup"
                aria-label="Mode"
                tabindex={-1}
                onKeyDown={onModeKey}
              >
                <For each={["chat", "act"] as const}>
                  {(value) => (
                    <Button
                      unstyled
                      type="button"
                      role="radio"
                      data-mode={value}
                      aria-checked={currentMode() === value ? "true" : "false"}
                      tabindex={currentMode() === value ? 0 : -1}
                      onClick={(event) => {
                        event.stopPropagation();
                        setMode(value);
                      }}
                    >
                      {value === "chat" ? "Chat" : "Act"}
                    </Button>
                  )}
                </For>
              </div>
              <div
                class="ui-rclc__perm-wrap"
                role="presentation"
                ref={(node) => {
                  permRef = node;
                }}
                onClick={(event) => event.stopPropagation()}
              >
                <DropdownMenu open={menuOpen()} onOpenChange={(next) => setMenuOpen(() => next)}>
                  <DropdownMenuTrigger
                    disabled={currentMode() === "chat"}
                    render={(triggerProps) => (
                      <Button
                        unstyled
                        {...triggerProps}
                        type="button"
                        class="ui-rclc__perm"
                        aria-label={`Permissions: ${permissionMeta().label}`}
                        title={
                          currentMode() === "chat"
                            ? "Chat only answers – it never changes anything"
                            : permissionMeta().note
                        }
                        data-tone={currentPermission() === "full" ? "alert" : undefined}
                        disabled={currentMode() === "chat"}
                      >
                        {currentPermission() === "ask" ? (
                          <ShieldIcon />
                        ) : currentPermission() === "edits" ? (
                          <PencilIcon />
                        ) : (
                          <BoltIcon />
                        )}
                        <span class="ui-rclc__perm-label">{permissionMeta().label}</span>
                        <ChevronIcon />
                      </Button>
                    )}
                  />
                  <DropdownMenuContent
                    unstyled
                    class="ui-rclc__menu"
                    side="top"
                    align="start"
                    sideOffset={6}
                    aria-label="What the agent may do"
                    container={permRef}
                  >
                    <DropdownMenuRadioGroup
                      value={currentPermission()}
                      onValueChange={(value) => {
                        if (value === "ask" || value === "edits" || value === "full") {
                          setPermission(value);
                        }
                      }}
                    >
                      <For each={PERMISSIONS}>
                        {(option) => (
                          <DropdownMenuRadioItem
                            unstyled
                            value={option.value}
                            class="ui-rclc__item"
                            data-tone={option.value === "full" ? "alert" : undefined}
                          >
                            <span class="ui-rclc__item-icon">
                              {option.value === "ask" ? (
                                <ShieldIcon />
                              ) : option.value === "edits" ? (
                                <PencilIcon />
                              ) : (
                                <BoltIcon />
                              )}
                            </span>
                            <span class="ui-rclc__item-text">
                              <span>{option.label}</span>
                              <span>{option.note}</span>
                            </span>
                            <span class="ui-rclc__item-check">
                              {currentPermission() === option.value && <CheckIcon />}
                            </span>
                          </DropdownMenuRadioItem>
                        )}
                      </For>
                    </DropdownMenuRadioGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
            <div class="ui-rclc__right">
              {share() !== undefined && (
                <span
                  class="ui-rclc__ctx"
                  data-high={high() ? "" : undefined}
                  title={`${percent()}% of the context window in use`}
                >
                  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                    <circle class="ui-rclc__ctx-track" cx="8" cy="8" r="6" />
                    <circle
                      class="ui-rclc__ctx-fill"
                      cx="8"
                      cy="8"
                      r="6"
                      stroke-dasharray={`${share()! * CIRC} ${CIRC}`}
                      transform="rotate(-90 8 8)"
                    />
                  </svg>
                  <span>{percent()}%</span>
                  <span class="ui-rclc__sr"> of the context in use</span>
                </span>
              )}
              {running() && trimmed() && (
                <>
                  <Button
                    unstyled
                    type="button"
                    class="ui-rclc__btn"
                    title="Queue for when the run is done (⌥ Enter)"
                    onClick={(event) => {
                      event.stopPropagation();
                      submit("queue");
                    }}
                  >
                    <QueueIcon />
                    Queue
                  </Button>
                  <Button
                    unstyled
                    type="button"
                    class="ui-rclc__btn"
                    data-solid=""
                    title="Steer the agent now (Enter)"
                    onClick={(event) => {
                      event.stopPropagation();
                      submit("steer");
                    }}
                  >
                    <SteerIcon />
                    Steer
                  </Button>
                </>
              )}
              {running() ? (
                <Button
                  unstyled
                  type="button"
                  class="ui-rclc__round"
                  data-stop=""
                  aria-label="Stop the run (Esc)"
                  title="Stop (Esc)"
                  onClick={(event) => {
                    event.stopPropagation();
                    props.onStop?.();
                  }}
                >
                  <StopIcon />
                </Button>
              ) : (
                <Button
                  unstyled
                  type="button"
                  class="ui-rclc__round"
                  aria-label="Send (Enter)"
                  title="Send (Enter)"
                  disabled={!trimmed()}
                  onClick={(event) => {
                    event.stopPropagation();
                    submit("send");
                  }}
                >
                  <SendIcon />
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>

      <p class="ui-rclc__sr" role="status" aria-live="polite">
        {announce()}
      </p>
    </section>
  );
}
