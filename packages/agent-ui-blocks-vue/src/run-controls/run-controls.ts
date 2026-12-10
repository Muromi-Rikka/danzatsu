import {
  computed,
  defineComponent,
  h,
  onMounted,
  shallowRef,
  useId,
  watch,
  type PropType,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import "@danzatsu/agent-ui-core/css/run-controls/run-controls.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@danzatsu/agent-ui-vue/dropdown-menu";
import { Textarea } from "@danzatsu/agent-ui-vue/textarea";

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

function answerParts(answer: string, steers: RunSteer[]): Array<VNode | string> {
  const nodes: Array<VNode | string> = [];
  let cursor = 0;
  const ordered = [...steers]
    .filter((note) => note.at <= answer.length)
    .toSorted((left, right) => left.at - right.at);
  for (const [index, note] of ordered.entries()) {
    const at = Math.max(cursor, Math.min(note.at, answer.length));
    if (at > cursor) nodes.push(answer.slice(cursor, at));
    nodes.push(
      h(
        "span",
        {
          class: "ui-rclc__steer",
          title: `You steered: ${note.text}`,
          key: `steer-${index}-${note.at}`,
        },
        [h(SteerIcon), h("span", null, note.text)],
      ),
    );
    cursor = at;
  }
  if (cursor < answer.length) nodes.push(answer.slice(cursor));
  return nodes;
}

function QueueIcon(): VNode {
  return h(
    "svg",
    {
      width: 14,
      height: 14,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.5",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    [
      h("path", {
        d: "M18 18H6C5.05719 18 4.58579 18 4.29289 17.7071C4 17.4142 4 16.9428 4 16C4 15.0572 4 14.5858 4.29289 14.2929C4.58579 14 5.05719 14 6 14H18C18.9428 14 19.4142 14 19.7071 14.2929C20 14.5858 20 15.0572 20 16C20 16.9428 20 17.4142 19.7071 17.7071C19.4142 18 18.9428 18 18 18Z",
      }),
      h("path", { d: "M4 10H20" }),
      h("path", { d: "M4 6H20" }),
    ],
  );
}

function CrossIcon(): VNode {
  return h(
    "svg",
    {
      width: 14,
      height: 14,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.5",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    [h("path", { d: "M18 6L6.00081 17.9992M17.9992 18L6 6.00085" })],
  );
}

function ShieldIcon(): VNode {
  return h(
    "svg",
    {
      width: 16,
      height: 16,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.5",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    [
      h("path", {
        d: "M18.7088 3.49534C16.8165 2.55382 14.5009 2 12 2C9.4991 2 7.1835 2.55382 5.29116 3.49534C4.36318 3.95706 3.89919 4.18792 3.4496 4.91378C3 5.63965 3 6.34248 3 7.74814V11.2371C3 16.9205 7.54236 20.0804 10.173 21.4338C10.9067 21.8113 11.2735 22 12 22C12.7265 22 13.0933 21.8113 13.8269 21.4338C16.4576 20.0804 21 16.9205 21 11.2371L21 7.74814C21 6.34249 21 5.63966 20.5504 4.91378C20.1008 4.18791 19.6368 3.95706 18.7088 3.49534Z",
      }),
    ],
  );
}

function PencilIcon(): VNode {
  return h(
    "svg",
    {
      width: 16,
      height: 16,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.5",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    [
      h("path", {
        d: "M16.4249 4.60509L17.4149 3.6151C18.2351 2.79497 19.5648 2.79497 20.3849 3.6151C21.205 4.43524 21.205 5.76493 20.3849 6.58507L19.3949 7.57506M16.4249 4.60509L9.76558 11.2644C9.25807 11.772 8.89804 12.4078 8.72397 13.1041L8 16L10.8959 15.276C11.5922 15.102 12.228 14.7419 12.7356 14.2344L19.3949 7.57506M16.4249 4.60509L19.3949 7.57506",
      }),
      h("path", {
        d: "M18.9999 13.5C18.9999 16.7875 18.9999 18.4312 18.092 19.5376C17.9258 19.7401 17.7401 19.9258 17.5375 20.092C16.4312 21 14.7874 21 11.4999 21H11C7.22876 21 5.34316 21 4.17159 19.8284C3.00003 18.6569 3 16.7712 3 13V12.5C3 9.21252 3 7.56879 3.90794 6.46244C4.07417 6.2599 4.2599 6.07417 4.46244 5.90794C5.56879 5 7.21252 5 10.5 5",
      }),
    ],
  );
}

function BoltIcon(): VNode {
  return h(
    "svg",
    {
      width: 16,
      height: 16,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.5",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    [
      h("path", {
        d: "M5.22576 11.3294L12.224 2.34651C12.7713 1.64397 13.7972 2.08124 13.7972 3.01707V9.96994C13.7972 10.5305 14.1995 10.985 14.6958 10.985H18.0996C18.8729 10.985 19.2851 12.0149 18.7742 12.6706L11.776 21.6535C11.2287 22.356 10.2028 21.9188 10.2028 20.9829V14.0301C10.2028 13.4695 9.80048 13.015 9.3042 13.015H5.90035C5.12711 13.015 4.71494 11.9851 5.22576 11.3294Z",
      }),
    ],
  );
}

function ChevronIcon(): VNode {
  return h(
    "svg",
    {
      width: 12,
      height: 12,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.5",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    [h("path", { d: "M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9" })],
  );
}

function CheckIcon(): VNode {
  return h(
    "svg",
    {
      width: 14,
      height: 14,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.5",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    [h("path", { d: "M5 14L8.5 17.5L19 6.5" })],
  );
}

function SteerIcon(): VNode {
  return h(
    "svg",
    {
      width: 14,
      height: 14,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.5",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    [
      h("path", {
        d: "M4 3V5.07692C4 7.07786 4 8.07833 4.14533 8.91545C4.94529 13.5235 8.90656 17.1376 13.90574 17.8674C14.8749 18 16.8068 18 19 18",
      }),
      h("path", { d: "M17 21C17.6068 20.4102 20 18.8403 20 18C20 17.1597 17.6068 15.5898 17 15" }),
    ],
  );
}

function StopIcon(): VNode {
  return h("svg", { width: 16, height: 16, viewBox: "0 0 24 24", "aria-hidden": "true" }, [
    h("rect", { x: 6, y: 6, width: 12, height: 12, rx: 3, fill: "currentColor" }),
  ]);
}

function SendIcon(): VNode {
  return h(
    "svg",
    {
      width: 16,
      height: 16,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.5",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    [
      h("path", { d: "M12 5.5V19" }),
      h("path", { d: "M18 11C18 11 13.5811 5.00001 12 5C10.4188 4.99999 6 11 6 11" }),
    ],
  );
}

function PlayIcon(): VNode {
  return h(
    "svg",
    {
      width: 14,
      height: 14,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.5",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    [
      h("path", {
        d: "M18.8906 12.846C18.5371 14.189 16.8667 15.138 13.5257 17.0361C10.296 18.8709 8.6812 19.7884 7.37983 19.4196C6.8418 19.2671 6.35159 18.9776 5.95624 18.5787C5 17.6139 5 15.7426 5 12C5 8.2574 5 6.3861 5.95624 5.42132C6.35159 5.02245 6.8418 4.73288 7.37983 4.58042C8.6812 4.21165 10.296 5.12907 13.5257 6.96393C16.8667 8.86197 18.5371 9.811 18.8906 11.154C19.0365 11.7084 19.0365 12.2916 18.8906 12.846Z",
      }),
    ],
  );
}

function RetryIcon(): VNode {
  return h(
    "svg",
    {
      width: 14,
      height: 14,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.5",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    [
      h("path", {
        d: "M20.0092 2V5.13219C20.0092 5.42605 19.6418 5.55908 19.4537 5.33333C17.6226 3.2875 14.9617 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12",
      }),
    ],
  );
}

function DismissIcon(): VNode {
  return h(
    "svg",
    {
      width: 14,
      height: 14,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.5",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    [h("path", { d: "M6 6l12 12M18 6 6 18" })],
  );
}

const Mark = defineComponent({
  name: "RunMark",
  props: {
    id: { type: String, required: true },
    busy: { type: Boolean, default: false },
  },
  setup(props) {
    const cells = computed(() => markCells(props.id));
    return () =>
      h(
        "span",
        { class: "ui-rclc__mark", "data-busy": props.busy ? "" : undefined, "aria-hidden": "true" },
        [
          MARK_SLOTS.map((slot, index) =>
            h("i", {
              key: slot.key,
              "data-on": cells.value[index] ? "" : undefined,
              style: { animationDelay: `${slot.delay}ms` },
            }),
          ),
        ],
      );
  },
});

export const RunControls = defineComponent({
  name: "RunControls",
  inheritAttrs: false,
  props: {
    agent: { type: Object as PropType<{ id: string; name: string }>, default: () => DEFAULT_AGENT },
    prompt: { type: String, default: undefined },
    answer: { type: String, default: "" },
    status: { type: String as PropType<RunStatus>, default: "idle" },
    steers: { type: Array as PropType<RunSteer[]>, default: () => NO_STEERS },
    queue: { type: Array as PropType<RunQueueItem[]>, default: () => NO_QUEUE },
    mode: { type: String as PropType<RunMode>, default: undefined },
    defaultMode: { type: String as PropType<RunMode>, default: "act" },
    onModeChange: { type: Function as PropType<(mode: RunMode) => void>, default: undefined },
    permission: { type: String as PropType<RunPermission>, default: undefined },
    defaultPermission: { type: String as PropType<RunPermission>, default: "ask" },
    onPermissionChange: {
      type: Function as PropType<(permission: RunPermission) => void>,
      default: undefined,
    },
    context: { type: Number, default: undefined },
    took: { type: Number, default: undefined },
    onSend: { type: Function as PropType<(text: string) => void>, default: undefined },
    onSteer: { type: Function as PropType<(text: string) => void>, default: undefined },
    onQueue: { type: Function as PropType<(text: string) => void>, default: undefined },
    onUnqueue: { type: Function as PropType<(id: string) => void>, default: undefined },
    onStop: { type: Function as PropType<() => void>, default: undefined },
    onResume: { type: Function as PropType<() => void>, default: undefined },
    onRetry: { type: Function as PropType<() => void>, default: undefined },
    onDismiss: { type: Function as PropType<() => void>, default: undefined },
    placeholder: { type: String, default: undefined },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const [currentMode, setMode] = useChange<RunMode>(
      () => props.mode,
      props.defaultMode,
      (next) => props.onModeChange?.(next),
    );
    const [currentPermission, setPermission] = useChange<RunPermission>(
      () => props.permission,
      props.defaultPermission,
      (next) => props.onPermissionChange?.(next),
    );
    const text = shallowRef("");
    const menuOpen = shallowRef(false);
    let menuJustClosed = false;
    const logRef = shallowRef<HTMLDivElement | null>(null);
    const fieldRef = shallowRef<{ $el?: HTMLElement } | null>(null);
    const permWrap = shallowRef<HTMLDivElement | null>(null);
    let stick = true;
    const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
    const keysId = `${id}-keys`;

    const running = computed(() => props.status === "running");
    const trimmed = computed(() => text.value.trim());

    watch(
      () => props.prompt,
      () => {
        stick = true;
      },
    );

    const syncScroll = () => {
      const log = logRef.value;
      if (!log || !stick) return;
      log.scrollTop = log.scrollHeight;
    };

    onMounted(syncScroll);
    watch(
      [() => props.answer, () => props.steers.length, () => props.status, () => props.prompt],
      syncScroll,
      {
        flush: "post",
      },
    );

    const onLogScroll = () => {
      const log = logRef.value;
      if (!log) return;
      stick = log.scrollHeight - log.scrollTop - log.clientHeight < 24;
    };

    const submit = (kind: "send" | "steer" | "queue") => {
      const value = text.value.trim();
      if (!value) return;
      if (kind === "queue") props.onQueue?.(value);
      else if (kind === "steer") props.onSteer?.(value);
      else props.onSend?.(value);
      text.value = "";
      fieldRef.value?.$el?.focus();
    };

    const onFieldKey = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
      event.preventDefault();
      if (!running.value) submit("send");
      else if (event.altKey) submit("queue");
      else submit("steer");
    };

    const onCardKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || menuOpen.value) return;
      if (menuJustClosed) {
        menuJustClosed = false;
        return;
      }
      if (running.value && props.onStop) {
        event.preventDefault();
        props.onStop();
      }
    };

    const onModeKey = (event: KeyboardEvent) => {
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
      event.preventDefault();
      const next: RunMode = currentMode() === "chat" ? "act" : "chat";
      setMode(next);
      (event.currentTarget as HTMLElement)
        .querySelector<HTMLButtonElement>(`[data-mode="${next}"]`)
        ?.focus();
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const agent = props.agent;
      const status = props.status;
      const answer = props.answer;
      const share =
        props.context === undefined ? undefined : Math.max(0, Math.min(1, props.context));
      const percent = share === undefined ? undefined : Math.round(share * 100);
      const high = share !== undefined && share >= 0.8;
      const queued = props.queue.length > 0;
      const counted = words(answer);
      const steered = props.steers.filter((note) => note.at <= answer.length).length > 0;
      const permissionMeta =
        PERMISSIONS.find((item) => item.value === currentPermission()) ?? PERMISSIONS[0]!;

      const stateLabel = running.value
        ? answer
          ? steered
            ? "Writing · steered"
            : "Writing"
          : "Thinking"
        : status === "stopped"
          ? "Stopped"
          : status === "error"
            ? "Connection lost"
            : status === "done"
              ? "Done"
              : "";

      const note = running.value
        ? undefined
        : status === "stopped" || status === "error"
          ? counted === 0
            ? "Stopped before it answered"
            : status === "error"
              ? "Stopped mid-answer"
              : `Stopped at ${counted} ${counted === 1 ? "word" : "words"}`
          : status === "done"
            ? props.took === undefined
              ? "Done"
              : `Done in ${clock(props.took)}`
            : undefined;

      const announce = [
        stateLabel ? `${agent.name}: ${stateLabel}` : "",
        queued ? `, ${props.queue.length} queued` : "",
      ].join("");

      const permissionIcon =
        currentPermission() === "ask"
          ? h(ShieldIcon)
          : currentPermission() === "edits"
            ? h(PencilIcon)
            : h(BoltIcon);

      const permissionTrigger = h(
        DropdownMenuTrigger,
        { unstyled: true, disabled: currentMode() === "chat" },
        {
          render: (scope: { props: Record<string, unknown> }) =>
            h(
              Button,
              {
                ...scope.props,
                unstyled: true,
                type: "button",
                className: "ui-rclc__perm",
                "aria-label": `Permissions: ${permissionMeta.label}`,
                title:
                  currentMode() === "chat"
                    ? "Chat only answers – it never changes anything"
                    : permissionMeta.note,
                "data-tone": currentPermission() === "full" ? "alert" : undefined,
                disabled: currentMode() === "chat",
              },
              {
                default: () => [
                  permissionIcon,
                  h("span", { class: "ui-rclc__perm-label" }, permissionMeta.label),
                  h(ChevronIcon),
                ],
              },
            ),
        },
      );

      const permissionContent = h(
        DropdownMenuContent,
        {
          unstyled: true,
          className: "ui-rclc__menu",
          side: "top",
          align: "start",
          sideOffset: 6,
          "aria-label": "What the agent may do",
          container: permWrap.value ?? undefined,
        },
        {
          default: () =>
            h(
              DropdownMenuRadioGroup,
              {
                value: currentPermission(),
                onValueChange: (value: string) => {
                  if (value === "ask" || value === "edits" || value === "full") {
                    setPermission(value);
                  }
                },
              },
              {
                default: () =>
                  PERMISSIONS.map((option) =>
                    h(
                      DropdownMenuRadioItem,
                      {
                        key: option.value,
                        unstyled: true,
                        value: option.value,
                        className: "ui-rclc__item",
                        "data-tone": option.value === "full" ? "alert" : undefined,
                      },
                      {
                        default: () => [
                          h("span", { class: "ui-rclc__item-icon" }, [
                            option.value === "ask"
                              ? h(ShieldIcon)
                              : option.value === "edits"
                                ? h(PencilIcon)
                                : h(BoltIcon),
                          ]),
                          h("span", { class: "ui-rclc__item-text" }, [
                            h("span", null, option.label),
                            h("span", null, option.note),
                          ]),
                          h("span", { class: "ui-rclc__item-check" }, [
                            currentPermission() === option.value ? h(CheckIcon) : null,
                          ]),
                        ],
                      },
                    ),
                  ),
              },
            ),
        },
      );

      const log = h(
        "div",
        {
          class: "ui-rclc__log",
          tabindex: 0,
          role: "region",
          "aria-label": "Conversation",
          ref: (node: unknown) => {
            logRef.value = node as HTMLDivElement | null;
          },
          onScroll: onLogScroll,
        },
        [
          props.prompt
            ? h("div", { class: "ui-rclc__turn" }, [
                props.prompt !== undefined ? h("p", { class: "ui-rclc__you" }, props.prompt) : null,
                h("div", { class: "ui-rclc__agent" }, [
                  h(Mark, { id: agent.id, busy: running.value }),
                  h("span", { class: "ui-rclc__name", title: agent.name }, agent.name),
                  h(
                    "span",
                    {
                      class: "ui-rclc__state",
                      "data-tone": status === "error" ? "alert" : undefined,
                    },
                    stateLabel,
                  ),
                ]),
                h("div", { class: "ui-rclc__answer", "data-empty": answer ? undefined : "" }, [
                  answer
                    ? answerParts(answer, props.steers)
                    : running.value && !answer
                      ? h("span", { class: "ui-rclc__dots", "aria-hidden": "true" }, [
                          h("i", null),
                          h("i", null),
                          h("i", null),
                        ])
                      : null,
                  running.value && answer
                    ? h("span", { class: "ui-rclc__caret", "aria-hidden": "true" })
                    : null,
                  (status === "stopped" || status === "error") && answer
                    ? h("span", {
                        class: "ui-rclc__cut",
                        "data-tone": status === "error" ? "alert" : undefined,
                        "aria-hidden": "true",
                      })
                    : null,
                ]),
                h("div", { class: "ui-rclc__after" }, [
                  running.value
                    ? h("span", { class: "ui-rclc__note", "data-keys": "" }, [
                        h("kbd", null, "Esc"),
                        " to stop",
                      ])
                    : note !== undefined
                      ? h("span", { class: "ui-rclc__note" }, note)
                      : null,
                  status === "stopped" || status === "error" || status === "done"
                    ? h("div", { class: "ui-rclc__acts" }, [
                        status === "stopped" || status === "error"
                          ? h(
                              Button,
                              {
                                unstyled: true,
                                type: "button",
                                className: "ui-rclc__act",
                                "data-main": "",
                                onClick: props.onResume,
                              },
                              { default: () => [h(PlayIcon), "Resume"] },
                            )
                          : null,
                        h(
                          Button,
                          {
                            unstyled: true,
                            type: "button",
                            className: "ui-rclc__act",
                            onClick: props.onRetry,
                          },
                          { default: () => [h(RetryIcon), "Retry"] },
                        ),
                        status === "stopped" || status === "error"
                          ? h(
                              Button,
                              {
                                unstyled: true,
                                type: "button",
                                className: "ui-rclc__act",
                                onClick: props.onDismiss,
                              },
                              { default: () => [h(DismissIcon), "Dismiss"] },
                            )
                          : null,
                      ])
                    : null,
                ]),
              ])
            : h("div", { class: "ui-rclc__empty" }, [
                h(Mark, { id: agent.id }),
                h("p", null, `Ask ${agent.name} anything – steer it or stop it while it works.`),
              ]),
        ],
      );

      const composer = h("div", { class: "ui-rclc__composer" }, [
        queued
          ? h(
              "ul",
              {
                class: "ui-rclc__queue",
                "aria-label": "Queued messages",
                "data-more": props.queue.length > QUEUE_VISIBLE ? "" : undefined,
              },
              props.queue.map((item, index) =>
                h("li", { key: item.id, class: "ui-rclc__queued" }, [
                  h(QueueIcon),
                  h("span", { class: "ui-rclc__queued-text", title: item.text }, item.text),
                  h("span", { class: "ui-rclc__queued-n" }, queueRank(index)),
                  h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      className: "ui-rclc__icon",
                      "aria-label": `Remove “${item.text}” from the queue`,
                      onClick: () => props.onUnqueue?.(item.id),
                    },
                    { default: () => h(CrossIcon) },
                  ),
                ]),
              ),
            )
          : null,
        h(
          "div",
          {
            class: "ui-rclc__write",
            onClick: () => fieldRef.value?.$el?.focus(),
          },
          [
            h(Textarea, {
              unstyled: true,
              ref: fieldRef,
              className: "ui-rclc__field",
              rows: 2,
              value: text.value,
              placeholder:
                props.placeholder ??
                (running.value ? "Steer the agent, or queue what's next…" : "Ask the agent…"),
              "aria-label": running.value ? "Steer or queue a message" : "Message",
              "aria-describedby": keysId,
              onValueChange: (value: string) => {
                text.value = value;
              },
              onKeydown: onFieldKey,
            }),
            h(
              "span",
              { id: keysId, class: "ui-rclc__sr" },
              running.value
                ? "Enter steers the agent now, Option Enter queues the message, Escape stops the run"
                : "Enter sends, Shift Enter adds a line",
            ),
            h("div", { class: "ui-rclc__tools" }, [
              h("div", { class: "ui-rclc__left" }, [
                h(
                  "div",
                  {
                    class: "ui-rclc__mode",
                    role: "radiogroup",
                    "aria-label": "Mode",
                    tabindex: -1,
                    onKeydown: onModeKey,
                  },
                  (["chat", "act"] as const).map((value) =>
                    h(
                      Button,
                      {
                        key: value,
                        unstyled: true,
                        type: "button",
                        role: "radio",
                        "data-mode": value,
                        "aria-checked": currentMode() === value,
                        tabindex: currentMode() === value ? 0 : -1,
                        onClick: (event: MouseEvent) => {
                          event.stopPropagation();
                          setMode(value);
                        },
                      },
                      { default: () => (value === "chat" ? "Chat" : "Act") },
                    ),
                  ),
                ),
                h(
                  "div",
                  {
                    class: "ui-rclc__perm-wrap",
                    role: "presentation",
                    ref: (node: unknown) => {
                      permWrap.value = node as HTMLDivElement | null;
                    },
                    onClick: (event: MouseEvent) => event.stopPropagation(),
                  },
                  [
                    h(
                      DropdownMenu,
                      {
                        open: menuOpen.value,
                        onOpenChange: (open: boolean) => {
                          menuOpen.value = open;
                          if (!open) {
                            menuJustClosed = true;
                            window.setTimeout(() => {
                              menuJustClosed = false;
                            }, 0);
                          }
                        },
                      },
                      { default: () => [permissionTrigger, permissionContent] },
                    ),
                  ],
                ),
              ]),
              h("div", { class: "ui-rclc__right" }, [
                share !== undefined
                  ? h(
                      "span",
                      {
                        class: "ui-rclc__ctx",
                        "data-high": high ? "" : undefined,
                        title: `${percent}% of the context window in use`,
                      },
                      [
                        h(
                          "svg",
                          { width: 16, height: 16, viewBox: "0 0 16 16", "aria-hidden": "true" },
                          [
                            h("circle", { class: "ui-rclc__ctx-track", cx: 8, cy: 8, r: 6 }),
                            h("circle", {
                              class: "ui-rclc__ctx-fill",
                              cx: 8,
                              cy: 8,
                              r: 6,
                              "stroke-dasharray": `${share * CIRC} ${CIRC}`,
                              transform: "rotate(-90 8 8)",
                            }),
                          ],
                        ),
                        h("span", null, `${percent}%`),
                        h("span", { class: "ui-rclc__sr" }, " of the context in use"),
                      ],
                    )
                  : null,
                running.value && trimmed.value
                  ? h(
                      Button,
                      {
                        unstyled: true,
                        type: "button",
                        className: "ui-rclc__btn",
                        title: "Queue for when the run is done (⌥ Enter)",
                        onClick: (event: MouseEvent) => {
                          event.stopPropagation();
                          submit("queue");
                        },
                      },
                      { default: () => [h(QueueIcon), "Queue"] },
                    )
                  : null,
                running.value && trimmed.value
                  ? h(
                      Button,
                      {
                        unstyled: true,
                        type: "button",
                        className: "ui-rclc__btn",
                        "data-solid": "",
                        title: "Steer the agent now (Enter)",
                        onClick: (event: MouseEvent) => {
                          event.stopPropagation();
                          submit("steer");
                        },
                      },
                      { default: () => [h(SteerIcon), "Steer"] },
                    )
                  : null,
                running.value
                  ? h(
                      Button,
                      {
                        unstyled: true,
                        type: "button",
                        className: "ui-rclc__round",
                        "data-stop": "",
                        "aria-label": "Stop the run (Esc)",
                        title: "Stop (Esc)",
                        onClick: (event: MouseEvent) => {
                          event.stopPropagation();
                          props.onStop?.();
                        },
                      },
                      { default: () => h(StopIcon) },
                    )
                  : h(
                      Button,
                      {
                        unstyled: true,
                        type: "button",
                        className: "ui-rclc__round",
                        "aria-label": "Send (Enter)",
                        title: "Send (Enter)",
                        disabled: !trimmed.value,
                        onClick: (event: MouseEvent) => {
                          event.stopPropagation();
                          submit("send");
                        },
                      },
                      { default: () => h(SendIcon) },
                    ),
              ]),
            ]),
          ],
        ),
      ]);

      return h(
        "section",
        {
          ...rest,
          class: cn("ui-rclc", props.className, attrClass as string | undefined),
          "data-status": status,
          "aria-label": `${agent.name} run`,
          onKeydown: onCardKey,
        },
        [
          log,
          composer,
          h("p", { class: "ui-rclc__sr", role: "status", "aria-live": "polite" }, announce),
        ],
      );
    };
  },
});
