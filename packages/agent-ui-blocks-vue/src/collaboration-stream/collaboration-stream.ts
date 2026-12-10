import {
  computed,
  defineComponent,
  h,
  onMounted,
  onScopeDispose,
  shallowRef,
  useId,
  watch,
  type CSSProperties,
  type PropType,
  type VNode,
  type VNodeChild,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/collaboration-stream/collaboration-stream.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import { Textarea } from "@danzatsu/agent-ui-vue/textarea";

export type StreamKind = "ask" | "reply" | "handoff" | "share" | "question" | "spawn";

type NodeContent = VNode | string | number | null | undefined;

export interface StreamAgent {
  id: string;
  name: string;
  model?: string;
  avatar?: NodeContent;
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
  icon?: NodeContent;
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
  logos?: Record<string, NodeContent>;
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

function calmMotion(): boolean {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

type AttachmentKind = "code" | "folder" | "table" | "doc";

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

function keyed<T>(items: readonly T[], identity: (item: T) => string) {
  return items.map((value, at) => ({ key: `${identity(value)}#${at}`, value }));
}

function onActivate(action: () => void) {
  return (event: KeyboardEvent) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    action();
  };
}

function Mark(props: {
  agentIndex: number;
  you?: boolean;
  busy?: boolean;
  color?: string;
  avatar?: NodeContent;
}): VNode {
  if (props.avatar) {
    return h(
      "span",
      { class: "ui-crsc__logo", "data-busy": props.busy ? "" : undefined, "aria-hidden": "true" },
      props.avatar,
    );
  }
  const bits = props.you
    ? ALL_PIXELS
    : (PIXEL_MASKS[props.agentIndex % PIXEL_MASKS.length] ?? PIXEL_MASKS[0]!);
  return h(
    "span",
    {
      class: "ui-crsc__mark",
      "data-you": props.you ? "" : undefined,
      "data-busy": props.busy ? "" : undefined,
      "aria-hidden": "true",
      style: props.color ? withVars({ "--ui-crsc-c": props.color }) : undefined,
    },
    PIXEL_CELLS.map((pixel) =>
      h("i", {
        key: pixel.key,
        "data-on": bits & pixel.bit ? "" : undefined,
        style: { animationDelay: `${pixel.delay}ms` },
      }),
    ),
  );
}

function ToolIcon(): VNode {
  return h(
    "svg",
    { width: "12", height: "12", viewBox: "0 0 12 12", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M3.8 3.6 1.6 6l2.2 2.4M8.2 3.6 10.4 6 8.2 8.4",
        stroke: "currentColor",
        "stroke-width": "1.3",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      }),
      h("path", {
        d: "M6.9 2.8 5.1 9.2",
        stroke: "currentColor",
        "stroke-width": "1.3",
        "stroke-linecap": "round",
        opacity: "0.5",
      }),
    ],
  );
}

function TableIcon(): VNode {
  return h(
    "svg",
    { width: "12", height: "12", viewBox: "0 0 12 12", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M3.3 1h3.9L10 3.8v6.4c0 .72-.58 1.3-1.3 1.3H3.3c-.72 0-1.3-.58-1.3-1.3V2.3C2 1.58 2.58 1 3.3 1Z",
        fill: "currentColor",
        opacity: "0.45",
      }),
      h("path", { d: "M7.2 1v1.8c0 .55.45 1 1 1H10Z", fill: "currentColor" }),
      h("rect", {
        x: "3.4",
        y: "5.6",
        width: "2.3",
        height: "1.6",
        rx: "0.4",
        fill: "currentColor",
      }),
      h("rect", {
        x: "6.3",
        y: "5.6",
        width: "2.3",
        height: "1.6",
        rx: "0.4",
        fill: "currentColor",
      }),
      h("rect", {
        x: "3.4",
        y: "7.8",
        width: "2.3",
        height: "1.6",
        rx: "0.4",
        fill: "currentColor",
      }),
      h("rect", {
        x: "6.3",
        y: "7.8",
        width: "2.3",
        height: "1.6",
        rx: "0.4",
        fill: "currentColor",
      }),
    ],
  );
}

function DocIcon(): VNode {
  return h(
    "svg",
    { width: "12", height: "12", viewBox: "0 0 12 12", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M3.3 1h3.9L10 3.8v6.4c0 .72-.58 1.3-1.3 1.3H3.3c-.72 0-1.3-.58-1.3-1.3V2.3C2 1.58 2.58 1 3.3 1Z",
        fill: "currentColor",
        opacity: "0.45",
      }),
      h("path", { d: "M7.2 1v1.8c0 .55.45 1 1 1H10Z", fill: "currentColor" }),
      h("path", {
        d: "M3.6 6h4.8M3.6 7.6h4.8M3.6 9.2h3.2",
        stroke: "currentColor",
        "stroke-width": "1",
        "stroke-linecap": "round",
      }),
    ],
  );
}

function FolderIcon(): VNode {
  return h(
    "svg",
    { width: "12", height: "12", viewBox: "0 0 12 12", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M1.6 3.3c0-.5.4-.9.9-.9h2c.31 0 .6.16.77.43l.46.72h3.67c.5 0 .9.4.9.9v4.25c0 .5-.4.9-.9.9H2.5c-.5 0-.9-.4-.9-.9V3.3Z",
        fill: "currentColor",
        opacity: "0.45",
      }),
      h("path", { d: "M1.6 5.1h8.8", stroke: "currentColor", "stroke-width": "1" }),
    ],
  );
}

function CloseIcon(): VNode {
  return h("svg", { viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true" }, [
    h("path", {
      d: "M4.6 4.6 11.4 11.4M11.4 4.6 4.6 11.4",
      stroke: "currentColor",
      "stroke-width": "1.5",
      "stroke-linecap": "round",
    }),
  ]);
}

function SendIcon(): VNode {
  return h("svg", { viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" }, [
    h("path", {
      d: "M12 5.5V19",
      stroke: "currentColor",
      "stroke-width": "1.8",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
    h("path", {
      d: "M18 11C18 11 13.5811 5.00001 12 5C10.4188 4.99999 6 11 6 11",
      stroke: "currentColor",
      "stroke-width": "1.8",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
  ]);
}

function LinkIcon(): VNode {
  return h(
    "svg",
    { width: "12", height: "12", viewBox: "0 0 12 12", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M5.2 7.6 4.4 8.4a1.9 1.9 0 0 1-2.7-2.7l1.6-1.6a1.9 1.9 0 0 1 2.7 0",
        stroke: "currentColor",
        "stroke-width": "1.3",
        "stroke-linecap": "round",
        opacity: "0.5",
      }),
      h("path", {
        d: "M6.8 4.4l.8-.8a1.9 1.9 0 0 1 2.7 2.7L8.7 7.9a1.9 1.9 0 0 1-2.7 0",
        stroke: "currentColor",
        "stroke-width": "1.3",
        "stroke-linecap": "round",
      }),
    ],
  );
}

function AttachmentIcon(props: { attachment: StreamAttachment }): VNode {
  if (props.attachment.kind?.toLowerCase() === "link") return LinkIcon();
  const kind = attachmentKind(props.attachment);
  if (kind === "table") return TableIcon();
  if (kind === "folder") return FolderIcon();
  if (kind === "doc") return DocIcon();
  return ToolIcon();
}

function PreviewContent(props: { attachment: StreamAttachment }): VNode {
  const kind = attachmentKind(props.attachment);
  const text = props.attachment.preview?.trim();
  if (!text) {
    return h("p", { class: "ui-crsc__window-empty" }, `No preview for ${props.attachment.label}`);
  }
  if (kind === "table") {
    const [head, ...rows] = text.split(/\r?\n/).map((line) => line.split(","));
    return h("table", { class: "ui-crsc__sheet" }, [
      head
        ? h("thead", {}, [
            h(
              "tr",
              {},
              keyed(head, (cell) => cell).map((cell) => h("th", { key: cell.key }, cell.value)),
            ),
          ])
        : null,
      h("tbody", {}, [
        keyed(rows, (row) => row.join(",")).map((row) =>
          h(
            "tr",
            { key: row.key },
            keyed(row.value, (cell) => cell).map((cell) => h("td", { key: cell.key }, cell.value)),
          ),
        ),
      ]),
    ]);
  }
  if (kind === "folder") {
    return h(
      "ul",
      { class: "ui-crsc__tree" },
      keyed(text.split(/\r?\n/), (line) => line).map((line) =>
        h("li", { key: line.key }, [
          line.value.endsWith("/") ? FolderIcon() : DocIcon(),
          line.value,
        ]),
      ),
    );
  }
  if (/\.md$/i.test(props.attachment.label)) {
    const rows = text
      .split(/\r?\n/)
      .filter((line, index, all) => line || !(all[index - 1] ?? "").startsWith("#"));
    return h(
      "div",
      { class: "ui-crsc__doc" },
      keyed(rows, (line) => line).map((row) => {
        const heading = /^#{1,3}\s+(.*)$/.exec(row.value);
        return heading
          ? h("p", { key: row.key, class: "ui-crsc__doc-h" }, heading[1])
          : h("p", { key: row.key }, row.value || "\u00A0");
      }),
    );
  }
  return h(
    "pre",
    {
      class: "ui-crsc__doc",
      "data-code":
        CODE_LABEL.test(props.attachment.label) || props.attachment.kind === "tool"
          ? ""
          : undefined,
    },
    text,
  );
}

function renderWithLogos(text: string, logos?: Record<string, NodeContent>): VNodeChild {
  const names = logos ? Object.keys(logos).filter(Boolean) : [];
  if (names.length === 0) return text;
  const sorted = [...names].toSorted((left, right) => right.length - left.length);
  const pattern = new RegExp(`(${sorted.map(escapeRegExp).join("|")})`, "g");
  return keyed(text.split(pattern), (part) => part).map((entry) => {
    const logo = logos?.[entry.value];
    if (!logo) return entry.value;
    return h("span", { key: entry.key, class: "ui-crsc__co" }, [
      h("span", { class: "ui-crsc__co-logo", "aria-hidden": "true" }, logo),
      entry.value,
    ]);
  });
}

export const CollaborationStream = defineComponent({
  name: "CollaborationStream",
  inheritAttrs: false,
  props: {
    agents: { type: Array as PropType<StreamAgent[]>, required: true },
    messages: { type: Array as PropType<StreamMessage[]>, required: true },
    task: { type: String, default: undefined },
    live: { type: Boolean, default: false },
    selected: { type: String as PropType<string | null>, default: undefined },
    onSelectedChange: {
      type: Function as PropType<(id: string | null) => void>,
      default: undefined,
    },
    focusAgent: { type: String as PropType<string | null>, default: undefined },
    onFocusAgentChange: {
      type: Function as PropType<(id: string | null) => void>,
      default: undefined,
    },
    onSend: { type: Function as PropType<(input: StreamSend) => void>, default: undefined },
    placeholder: { type: String, default: DEFAULT_PLACEHOLDER },
    logos: { type: Object as PropType<Record<string, NodeContent>>, default: undefined },
    maxHeight: { type: Number, default: 520 },
    title: { type: String, default: "Agent chat" },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const [picked, setPicked] = useChange<string | null>(
      () => props.selected,
      null,
      (next) => props.onSelectedChange?.(next),
    );
    const [activeAgent, setActiveAgent] = useChange<string | null>(
      () => props.focusAgent,
      null,
      (next) => props.onFocusAgentChange?.(next),
    );

    const text = shallowRef("");
    const reply = shallowRef<string | null>(null);
    const menuOpen = shallowRef(false);
    const menuQuery = shallowRef("");
    const activeOption = shallowRef(0);
    const preview = shallowRef<{ messageId: string; index: number } | null>(null);
    const fresh = shallowRef<ReadonlySet<string>>(new Set<string>());
    const flash = shallowRef<string | null>(null);
    const more = shallowRef<"" | "start" | "end" | "both">("");
    const newCount = shallowRef(0);
    const focusedId = shallowRef<string | null>(null);
    const tabFocus = shallowRef<string | null>(null);

    const menuId = useId();
    const rootRef = shallowRef<HTMLDivElement | null>(null);
    const itemRefs = new Map<string, HTMLElement>();
    const itemRefFns = new Map<string, (element: unknown) => void>();
    const previewTriggerRef = shallowRef<HTMLElement | null>(null);
    let seen: Set<string> | null = null;
    let previousLength = props.messages.length;
    let bottom = true;
    let timers: number[] = [];

    const later = (run: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        timers = timers.filter((timer) => timer !== id);
        run();
      }, ms);
      timers.push(id);
    };

    onScopeDispose(() => {
      for (const timer of timers) window.clearTimeout(timer);
      timers = [];
    });

    const agentIndex = (id: string) => {
      const index = props.agents.findIndex((agent) => agent.id === id);
      return index === -1 ? 0 : index;
    };

    const agentOf = (id: string) => props.agents.find((agent) => agent.id === id);

    const nameOf = (id: string) => {
      if (id === "you") return "You";
      if (id === "all") return "everyone";
      return agentOf(id)?.name ?? id;
    };

    const showComposer = () => Boolean(props.onSend);

    const shown = computed(() =>
      activeAgent() === null
        ? props.messages
        : props.messages.filter(
            (message) =>
              message.from === activeAgent() || toList(message.to).includes(activeAgent()!),
          ),
    );

    const tabs = computed(() => {
      const present: string[] = [];
      for (const message of props.messages) {
        if (message.kind === "spawn" || present.includes(message.from)) continue;
        if (message.from === "you" || props.agents.some((entry) => entry.id === message.from)) {
          present.push(message.from);
        }
      }
      return [
        {
          id: null as string | null,
          label: "Everyone",
          agent: undefined as StreamAgent | undefined,
        },
        ...present.map((id) => ({
          id: id as string | null,
          label: id === "you" ? "You" : (props.agents.find((entry) => entry.id === id)?.name ?? id),
          agent: props.agents.find((entry) => entry.id === id),
        })),
      ];
    });

    const selectedId = computed(() =>
      picked() !== null && props.messages.some((message) => message.id === picked())
        ? picked()
        : null,
    );
    const keeps = computed(() => selectedId.value !== null || activeAgent() !== null);
    const keepsMessage = (message: StreamMessage): boolean => {
      if (selectedId.value !== null) return message.id === selectedId.value;
      if (activeAgent() === null) return true;
      return (
        message.from === activeAgent() ||
        toList(message.to).includes(activeAgent()!) ||
        (toList(message.to).includes("all") && message.from !== activeAgent())
      );
    };

    const answered = computed(
      () =>
        new Set(
          props.messages
            .filter(
              (message): message is StreamMessage & { replyTo: string } =>
                message.from === "you" && Boolean(message.replyTo),
            )
            .map((message) => message.replyTo),
        ),
    );

    const rovingId = computed(() =>
      focusedId.value !== null && props.messages.some((message) => message.id === focusedId.value)
        ? focusedId.value
        : (shown.value[shown.value.length - 1]?.id ?? null),
    );

    const previewMessage = computed(() =>
      preview.value
        ? props.messages.find((message) => message.id === preview.value!.messageId)
        : undefined,
    );
    const previewAttachment = computed(() =>
      preview.value && previewMessage.value
        ? previewMessage.value.attachments?.[preview.value.index]
        : undefined,
    );
    const replyMessage = computed(() =>
      reply.value ? props.messages.find((message) => message.id === reply.value) : undefined,
    );

    const named = computed(() => {
      const ids = new Set<string>();
      if (replyMessage.value) ids.add(replyMessage.value.from);
      for (const agent of [...props.agents]
        .toSorted((a, b) => b.name.length - a.name.length)
        .filter((entry) => text.value.toLowerCase().includes(`@${entry.name.toLowerCase()}`))) {
        ids.add(agent.id);
      }
      ids.delete("you");
      return [...ids];
    });

    const options = computed(() => {
      const query = menuQuery.value.trim().toLowerCase();
      if (!query) return props.agents.slice(0, 6);
      return props.agents.filter((agent) => agent.name.toLowerCase().includes(query)).slice(0, 6);
    });

    const measuredOption = computed(() =>
      Math.min(Math.max(activeOption.value, 0), Math.max(options.value.length - 1, 0)),
    );
    const menuShown = computed(() => menuOpen.value && options.value.length > 0);

    const pick = (id: string | null) => {
      if (id !== null) {
        focusedId.value = id;
        setActiveAgent(null);
      }
      setPicked(picked() === id ? null : id);
    };

    const fieldEl = (): HTMLTextAreaElement | null =>
      rootRef.value?.querySelector<HTMLTextAreaElement>(".ui-crsc__field") ?? null;

    const startReply = (id: string) => {
      reply.value = id;
      setPicked(null);
      requestAnimationFrame(() => fieldEl()?.focus());
    };

    const jumpTo = (id: string) => {
      const element = itemRefs.get(id);
      element?.scrollIntoView({ block: "nearest", behavior: calmMotion() ? "auto" : "smooth" });
      focusedId.value = id;
      flash.value = id;
      later(() => {
        if (flash.value === id) flash.value = null;
      }, FLASH_MS);
    };

    const openPreview = (messageId: string, index: number, trigger: HTMLElement) => {
      previewTriggerRef.value = trigger;
      preview.value = { messageId, index };
    };

    const closePreview = () => {
      preview.value = null;
    };

    const scrollEl = (): HTMLDivElement | null =>
      rootRef.value?.querySelector<HTMLDivElement>(".ui-crsc__scroll") ?? null;
    const tabsEl = (): HTMLDivElement | null =>
      rootRef.value?.querySelector<HTMLDivElement>(".ui-crsc__tabs") ?? null;
    const windowEl = (): HTMLDivElement | null =>
      rootRef.value?.querySelector<HTMLDivElement>(".ui-crsc__window") ?? null;

    const showLatest = () => {
      const element = scrollEl();
      if (!element) return;
      element.scrollTo({
        top: element.scrollHeight,
        behavior: calmMotion() ? "auto" : "smooth",
      });
      newCount.value = 0;
    };

    const onScroll = () => {
      const element = scrollEl();
      if (!element) return;
      const atBottom = element.scrollHeight - element.scrollTop - element.clientHeight < 24;
      bottom = atBottom;
      if (atBottom) newCount.value = 0;
    };

    watch(
      () => props.messages,
      (messages) => {
        const ids = messages.map((message) => message.id);
        if (seen === null) {
          seen = new Set(ids);
          return;
        }
        const addedIds = ids.filter((id) => !seen?.has(id));
        for (const id of ids) seen.add(id);
        if (addedIds.length === 0) return;
        fresh.value = new Set(addedIds);
        later(() => {
          fresh.value = new Set();
        }, FRESH_MS);
      },
      { immediate: true, flush: "post" },
    );

    const lastTyping = computed(() => props.messages[props.messages.length - 1]?.typing);

    watch(
      () => props.messages.length,
      () => {
        const element = scrollEl();
        const added = props.messages.length - previousLength;
        previousLength = props.messages.length;
        if (!element) return;
        if (bottom) {
          element.scrollTo({
            top: element.scrollHeight,
            behavior: calmMotion() || added <= 0 ? "auto" : "smooth",
          });
        } else if (added > 0) {
          newCount.value += added;
        }
      },
      { flush: "post" },
    );

    watch(
      lastTyping,
      (typing) => {
        const element = scrollEl();
        if (element && typing !== undefined && bottom) {
          element.scrollTop = element.scrollHeight;
        }
      },
      { flush: "post" },
    );

    const measureTabs = () => {
      const element = tabsEl();
      if (!element) return;
      const start = element.scrollLeft > 2;
      const end = element.scrollLeft + element.clientWidth < element.scrollWidth - 2;
      more.value = start && end ? "both" : start ? "start" : end ? "end" : "";
    };

    onMounted(() => {
      measureTabs();
      const scroller = scrollEl();
      if (scroller) {
        scroller.scrollTo({ top: scroller.scrollHeight, behavior: "auto" });
        if (lastTyping.value !== undefined && bottom) {
          scroller.scrollTop = scroller.scrollHeight;
        }
      }
      const element = tabsEl();
      if (!element) return;
      const observer = new ResizeObserver(measureTabs);
      observer.observe(element);
      element.addEventListener("scroll", measureTabs, { passive: true });
      onScopeDispose(() => {
        observer.disconnect();
        element.removeEventListener("scroll", measureTabs);
      });
    });

    watch(
      preview,
      (value, _old, onCleanup) => {
        if (!value) return;
        const element = windowEl();
        const trigger = previewTriggerRef.value;
        element?.querySelector<HTMLElement>(".ui-crsc__preview-close")?.focus();
        const onKey = (event: globalThis.KeyboardEvent) => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            closePreview();
            return;
          }
          if (event.key !== "Tab") return;
          const items = Array.from(
            element?.querySelectorAll<HTMLButtonElement>("button, [tabindex='0']") ?? [],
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
      },
      { immediate: true, flush: "post" },
    );

    watch(
      [keeps, selectedId],
      (_values, _old, onCleanup) => {
        if (!keeps.value) return;
        const onPointerDown = (event: globalThis.PointerEvent) => {
          const target = event.target;
          if (!(target instanceof Node)) return;
          if (windowEl()?.contains(target)) return;
          if (selectedId.value !== null && !itemRefs.get(selectedId.value)?.contains(target)) {
            setPicked(null);
          }
          if (rootRef.value && !rootRef.value.contains(target)) setActiveAgent(null);
        };
        document.addEventListener("pointerdown", onPointerDown);
        onCleanup(() => document.removeEventListener("pointerdown", onPointerDown));
      },
      { immediate: true, flush: "post" },
    );

    const onTabsKeyDown = (event: KeyboardEvent) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      const buttons = Array.from(
        tabsEl()?.querySelectorAll<HTMLButtonElement>(".ui-crsc__tab") ?? [],
      );
      const active = document.activeElement;
      const current = buttons.findIndex((button) => button === active);
      if (current === -1) return;
      const rtl = tabsEl() ? getComputedStyle(tabsEl()!).direction === "rtl" : false;
      const step =
        event.key === "ArrowRight"
          ? rtl
            ? -1
            : 1
          : event.key === "ArrowLeft"
            ? rtl
              ? 1
              : -1
            : 0;
      const next =
        event.key === "Home"
          ? 0
          : event.key === "End"
            ? buttons.length - 1
            : Math.min(buttons.length - 1, Math.max(0, current + step));
      event.preventDefault();
      buttons[next]?.focus();
      buttons[next]?.scrollIntoView({ block: "nearest", inline: "nearest" });
    };

    const onStreamKeyDown = (event: KeyboardEvent) => {
      const stream = rootRef.value?.querySelector<HTMLElement>(".ui-crsc__stream");
      const items = Array.from(
        stream?.querySelectorAll<HTMLElement>(".ui-crsc__msg, .ui-crsc__system") ?? [],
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
        const element = items[active];
        if (!element) return;
        const id = element.dataset.streamId;
        if (id) pick(id);
      }
    };

    const onRootKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (preview.value) return;
      if (menuOpen.value) return;
      if (reply.value) {
        reply.value = null;
        return;
      }
      if (picked() !== null) {
        setPicked(null);
        return;
      }
      if (activeAgent() !== null) setActiveAgent(null);
    };

    const openMenu = (query = "") => {
      menuQuery.value = query;
      activeOption.value = 0;
      menuOpen.value = true;
    };

    const choose = (agent: StreamAgent) => {
      menuOpen.value = false;
      menuQuery.value = "";
      const element = fieldEl();
      const caret = element?.selectionStart ?? text.value.length;
      const before = text.value.slice(0, caret);
      const after = text.value.slice(caret);
      const token = /@[^\s@]*$/.exec(before);
      const prefix = token
        ? before.replace(/@[^\s@]*$/, `@${agent.name} `)
        : `${before}${before && !/\s$/.test(before) ? " " : ""}@${agent.name} `;
      text.value = prefix + after;
      requestAnimationFrame(() => {
        const field = fieldEl();
        field?.focus();
        field?.setSelectionRange(prefix.length, prefix.length);
      });
    };

    const onFieldChange = (event: Event) => {
      const target = event.target as HTMLTextAreaElement;
      const next = target.value;
      text.value = next;
      const caret = target.selectionStart ?? next.length;
      const before = next.slice(0, caret);
      if (/(^|\s)@[^\s@]*$/.test(before)) openMenu(/(^|\s)@([^\s@]*)$/.exec(before)?.[2] ?? "");
      else if (menuOpen.value) menuOpen.value = false;
    };

    const send = () => {
      const body = text.value.trim();
      if (!body || !props.onSend) return;
      props.onSend({
        text: body,
        to: named.value.length > 0 ? named.value : ["all"],
        ...(reply.value ? { replyTo: reply.value } : {}),
      });
      text.value = "";
      reply.value = null;
      menuOpen.value = false;
    };

    const onFieldKeyDown = (event: KeyboardEvent) => {
      if (menuShown.value) {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          const step = event.key === "ArrowDown" ? 1 : -1;
          const length = Math.max(options.value.length, 1);
          activeOption.value = (measuredOption.value + step + length) % length;
          return;
        }
        if (event.key === "Home" || event.key === "End") {
          event.preventDefault();
          activeOption.value = event.key === "Home" ? 0 : Math.max(options.value.length - 1, 0);
          return;
        }
        if (event.key === "Enter" || event.key === "Tab") {
          const option = options.value[measuredOption.value];
          if (option) {
            event.preventDefault();
            choose(option);
            return;
          }
        }
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          menuOpen.value = false;
          return;
        }
      }
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        send();
        return;
      }
      if (event.key === "Escape" && reply.value) {
        event.preventDefault();
        event.stopPropagation();
        reply.value = null;
      }
    };

    const itemRefFor = (id: string) => {
      let fn = itemRefFns.get(id);
      if (!fn) {
        fn = (element: unknown) => {
          if (element) itemRefs.set(id, element as HTMLElement);
          else itemRefs.delete(id);
        };
        itemRefFns.set(id, fn);
      }
      return fn;
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const toolbarLabel = `${props.title}${props.task ? `: ${props.task}` : ""} – show messages of`;
      const scrollStyle: CSSProperties = showComposer()
        ? { height: `${props.maxHeight}px` }
        : { maxHeight: `${props.maxHeight}px` };

      const tabNodes = tabs.value.map((tab) => {
        const pressed = activeAgent() === tab.id;
        return h(
          Button,
          {
            unstyled: true,
            key: tab.id ?? "everyone",
            type: "button",
            className: "ui-crsc__tab",
            "aria-pressed": pressed,
            tabindex: tabFocus.value === tab.id ? 0 : -1,
            title: tab.agent
              ? [tab.agent.name, tab.agent.model].filter(Boolean).join(" · ")
              : tab.id === "you"
                ? "You"
                : undefined,
            onFocus: () => {
              tabFocus.value = tab.id;
            },
            onClick: () => {
              setPicked(null);
              setActiveAgent(tab.id === null ? null : activeAgent() === tab.id ? null : tab.id);
            },
          },
          () => [
            tab.id !== null
              ? h(Mark, {
                  agentIndex: tab.agent ? agentIndex(tab.agent.id) : 0,
                  you: tab.id === "you",
                  color: tab.agent ? PALETTE[agentIndex(tab.agent.id) % PALETTE.length] : undefined,
                  avatar: tab.agent?.avatar,
                })
              : null,
            tab.id === null
              ? tab.label
              : h("span", { class: "ui-crsc__tab-name", dir: "auto" }, tab.label),
          ],
        );
      });

      const messageNodes = shown.value.map((message, index) => {
        const previous = shown.value[index - 1];
        const fromName = nameOf(message.from);
        const recipients = toList(message.to);
        const recipientNames = recipients.map(nameOf).join(", ");
        const same = previous
          ? previous.kind !== "spawn" &&
            message.kind !== "spawn" &&
            previous.from === message.from &&
            sameTo(previous.to, message.to) &&
            !previous.typing
          : false;
        const isPicked = picked() === message.id;
        const attention =
          message.kind === "question" &&
          !message.typing &&
          recipients.includes("you") &&
          !answered.value.has(message.id);
        const isRetained = keeps.value && keepsMessage(message);
        const isFresh = fresh.value.has(message.id);
        const isFlash = flash.value === message.id;
        const at = stampOf(message.at);

        if (message.kind === "spawn" && recipients.length === 1) {
          return h(
            "div",
            {
              key: message.id,
              ref: itemRefFor(message.id),
              tabindex: rovingId.value === message.id ? 0 : -1,
              class: "ui-crsc__system",
              "data-stream-id": message.id,
              "data-same": same ? "" : undefined,
              "data-fresh": isFresh ? "" : undefined,
              "data-kept": isRetained ? "" : undefined,
              "aria-label": `${fromName} started ${recipientNames}: ${message.text}`,
              onFocus: (event: FocusEvent) => {
                if (event.target === event.currentTarget) focusedId.value = message.id;
              },
              onClick: () => pick(message.id),
              onKeydown: onActivate(() => pick(message.id)),
            },
            [
              h("span", { class: "ui-crsc__system-text", dir: "auto", title: message.text }, [
                `${fromName} started`,
                h("span", { class: "ui-crsc__system-name" }, recipientNames),
              ]),
            ],
          );
        }

        const quoted = message.replyTo
          ? props.messages.find((entry) => entry.id === message.replyTo)
          : undefined;
        const quoteAbove = quoted !== undefined && previous?.id === quoted.id;
        const showQuote = quoted !== undefined && !quoteAbove;
        const plainQuote = quoted === undefined && !same;
        const quotePrefix = quoted !== undefined && recipients.includes(quoted.from);

        const quoteNodes: (VNode | null)[] = [];
        if (showQuote && quoted) {
          quoteNodes.push(
            h(
              Button,
              {
                unstyled: true,
                type: "button",
                className: "ui-crsc__quote",
                tabindex: -1,
                "aria-label": `Replying to ${nameOf(quoted.from)}: ${quoted.text} – show it`,
                onClick: (event: MouseEvent) => {
                  event.stopPropagation();
                  jumpTo(quoted.id);
                },
              },
              () => [
                h("span", { class: "ui-crsc__quote-name", dir: "auto" }, [
                  quotePrefix ? h("span", { class: "ui-crsc__quote-to" }, "to") : null,
                  h(Mark, {
                    agentIndex: agentIndex(quoted.from),
                    you: quoted.from === "you",
                    color:
                      quoted.from === "you"
                        ? undefined
                        : PALETTE[agentIndex(quoted.from) % PALETTE.length],
                    avatar: agentOf(quoted.from)?.avatar,
                  }),
                  nameOf(quoted.from),
                ]),
                h("span", { class: "ui-crsc__quote-text", dir: "auto" }, quoted.text),
              ],
            ),
          );
        } else if (plainQuote) {
          quoteNodes.push(
            h("span", { class: "ui-crsc__quote", "data-only": "" }, [
              h("span", { class: "ui-crsc__quote-name", dir: "auto" }, [
                h("span", { class: "ui-crsc__quote-to" }, "to"),
                recipients.includes("all")
                  ? "Everyone"
                  : recipients
                      .slice(0, recipients.length > RECIPIENT_CAP ? 2 : RECIPIENT_CAP)
                      .map((id) =>
                        h("span", { key: id, class: "ui-crsc__quote-who" }, [
                          h(Mark, {
                            agentIndex: agentIndex(id),
                            you: id === "you",
                            color:
                              id === "you" ? undefined : PALETTE[agentIndex(id) % PALETTE.length],
                            avatar: agentOf(id)?.avatar,
                          }),
                          nameOf(id),
                        ]),
                      ),
                recipients.length > RECIPIENT_CAP && !recipients.includes("all")
                  ? h(
                      "span",
                      { class: "ui-crsc__quote-more", title: recipients.map(nameOf).join(", ") },
                      `+${recipients.length - 2}`,
                    )
                  : null,
              ]),
            ]),
          );
        }

        const bodyNodes: (VNode | string | null)[] = [];
        if (message.typing) {
          bodyNodes.push(
            h("span", { class: "ui-crsc__shimmer", "data-text": "Writing…" }, "Writing…"),
          );
        } else {
          bodyNodes.push(
            h(
              "p",
              { class: "ui-crsc__text", dir: "auto" },
              renderWithLogos(message.text, props.logos) as never,
            ),
          );
        }
        if (!message.typing && message.attachments?.length) {
          bodyNodes.push(
            h(
              "div",
              { class: "ui-crsc__files", dir: "auto" },
              keyed(message.attachments, (attachment) => attachment.label).map(
                ({ key, value: attachment }, slot) =>
                  h(
                    Button,
                    {
                      unstyled: true,
                      key,
                      type: "button",
                      className: "ui-crsc__file",
                      title: attachment.label,
                      "aria-label": `Open ${attachment.label}`,
                      "aria-haspopup": "dialog",
                      tabindex: rovingId.value === message.id ? 0 : -1,
                      onKeydown: (event: KeyboardEvent) => event.stopPropagation(),
                      onClick: (event: MouseEvent) => {
                        event.stopPropagation();
                        openPreview(message.id, slot, event.currentTarget as HTMLElement);
                      },
                    },
                    () => [
                      AttachmentIcon({ attachment }),
                      h(
                        "span",
                        { class: "ui-crsc__file-name", dir: "auto" },
                        attachment.kind === "link" || attachment.kind === "tool"
                          ? attachment.label
                          : shortLabel(attachment.label),
                      ),
                    ],
                  ),
              ),
            ),
          );
        }

        const headNodes = same
          ? []
          : [
              h("span", { class: "ui-crsc__side" }, [
                h(Mark, {
                  agentIndex: agentIndex(message.from),
                  you: message.from === "you",
                  busy: message.typing,
                  color:
                    message.from === "you"
                      ? undefined
                      : PALETTE[agentIndex(message.from) % PALETTE.length],
                  avatar: agentOf(message.from)?.avatar,
                }),
              ]),
            ];

        const headInner: (VNode | string | null)[] = same
          ? []
          : [
              h("span", { class: "ui-crsc__from", dir: "auto" }, fromName),
              message.kind === "handoff" ? h("span", { class: "ui-crsc__tag" }, "Handoff") : null,
              attention ? h("span", { class: "ui-crsc__needs" }, "Needs you") : null,
              attention && showComposer()
                ? h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      className: "ui-crsc__reply",
                      tabindex: rovingId.value === message.id ? 0 : -1,
                      "aria-label": `Reply to ${fromName}`,
                      onPointerdown: (event: PointerEvent) => event.stopPropagation(),
                      onClick: (event: MouseEvent) => {
                        event.stopPropagation();
                        startReply(message.id);
                      },
                    },
                    () => "Reply",
                  )
                : null,
              at && !message.typing ? h("span", { class: "ui-crsc__at" }, at) : null,
            ];

        const detailsNodes = message.details
          ? [
              h(
                "div",
                {
                  class: "ui-crsc__more",
                  inert: isPicked ? undefined : "",
                  "data-open": isPicked ? "" : undefined,
                },
                [
                  h(
                    "div",
                    {
                      class: "ui-crsc__card",
                      onClick: (event: MouseEvent) => event.stopPropagation(),
                      onKeydown: (event: KeyboardEvent) => event.stopPropagation(),
                    },
                    [
                      message.details.facts?.length
                        ? h(
                            "dl",
                            { class: "ui-crsc__facts" },
                            message.details.facts.map((fact) =>
                              h("div", { key: fact.label }, [
                                h("dt", {}, fact.label),
                                h("dd", {}, fact.value),
                              ]),
                            ),
                          )
                        : null,
                      message.details.items?.length
                        ? h(
                            "ul",
                            { class: "ui-crsc__items" },
                            keyed(message.details.items, (entry) =>
                              typeof entry === "string" ? entry : entry.label,
                            ).map((raw) => {
                              const item: StreamDetailItem =
                                typeof raw.value === "string" ? { label: raw.value } : raw.value;
                              return h("li", { key: raw.key, class: "ui-crsc__item" }, [
                                h("span", { class: "ui-crsc__tile", "aria-hidden": "true" }, [
                                  item.icon ?? h("span", { class: "ui-crsc__tile-dot" }),
                                ]),
                                h(
                                  "span",
                                  {
                                    class: "ui-crsc__item-label",
                                    dir: "auto",
                                    title: item.label,
                                  },
                                  item.label,
                                ),
                                item.detail
                                  ? h(
                                      "span",
                                      {
                                        class: "ui-crsc__item-detail",
                                        dir: "auto",
                                        title: item.detail,
                                      },
                                      item.detail,
                                    )
                                  : null,
                              ]);
                            }),
                          )
                        : null,
                    ],
                  ),
                ],
              ),
            ]
          : [];

        return h(
          "div",
          {
            key: message.id,
            ref: itemRefFor(message.id),
            tabindex: rovingId.value === message.id ? 0 : -1,
            class: "ui-crsc__msg",
            "data-stream-id": message.id,
            "data-you": message.from === "you" ? "" : undefined,
            "data-typing": message.typing ? "" : undefined,
            "data-selected": isPicked ? "" : undefined,
            "aria-current": isPicked ? "true" : undefined,
            "data-same": same ? "" : undefined,
            "data-fresh": isFresh ? "" : undefined,
            "data-kept": isRetained ? "" : undefined,
            "data-flash": isFlash ? "" : undefined,
            "aria-label": message.typing
              ? `${fromName} to ${recipientNames}${at ? `, ${at}` : ""}: writing…`
              : `${fromName} to ${recipientNames}${at ? `, ${at}` : ""}: ${message.text}`,
            onFocus: (event: FocusEvent) => {
              if (event.target === event.currentTarget) focusedId.value = message.id;
            },
            onClick: () => {
              const opening = picked() !== message.id;
              pick(message.id);
              if (opening && message.details) {
                later(() => {
                  itemRefs
                    .get(message.id)
                    ?.querySelector(".ui-crsc__more")
                    ?.scrollIntoView({
                      block: "nearest",
                      behavior: calmMotion() ? "auto" : "smooth",
                    });
                }, 340);
              }
            },
            onKeydown: onActivate(() => pick(message.id)),
          },
          [
            ...headNodes,
            h("div", { class: "ui-crsc__body" }, [
              ...(same ? [] : [h("div", { class: "ui-crsc__head" }, headInner)]),
              ...quoteNodes,
              ...bodyNodes,
            ]),
            ...detailsNodes,
          ],
        );
      });

      const previewNode =
        preview.value && previewMessage.value && previewAttachment.value
          ? h(
              "div",
              {
                class: "ui-crsc__preview",
                onPointerdown: (event: PointerEvent) => {
                  if (event.target === event.currentTarget) closePreview();
                },
              },
              [
                h(
                  "div",
                  {
                    class: "ui-crsc__window",
                    role: "dialog",
                    "aria-modal": "true",
                    "aria-label": previewAttachment.value.label,
                  },
                  [
                    h("div", { class: "ui-crsc__window-head" }, [
                      h("span", { class: "ui-crsc__window-icon" }, [
                        AttachmentIcon({ attachment: previewAttachment.value }),
                      ]),
                      h("span", { class: "ui-crsc__window-title" }, [
                        h("span", { class: "ui-crsc__window-name" }, previewAttachment.value.label),
                        h("span", { class: "ui-crsc__window-meta" }, [
                          h(Mark, {
                            agentIndex: agentIndex(previewMessage.value.from),
                            you: previewMessage.value.from === "you",
                            color:
                              previewMessage.value.from === "you"
                                ? undefined
                                : PALETTE[agentIndex(previewMessage.value.from) % PALETTE.length],
                            avatar: agentOf(previewMessage.value.from)?.avatar,
                          }),
                          `${nameOf(previewMessage.value.from)}${stampOf(previewMessage.value.at) ? ` · ${stampOf(previewMessage.value.at)}` : ""}${previewAttachment.value.meta ? ` · ${previewAttachment.value.meta}` : ""}`,
                        ]),
                      ]),
                      h(
                        Button,
                        {
                          unstyled: true,
                          type: "button",
                          className: "ui-crsc__preview-close",
                          "aria-label": "Close preview",
                          onClick: closePreview,
                        },
                        () => CloseIcon(),
                      ),
                    ]),
                    h("div", { class: "ui-crsc__window-body", tabindex: 0 }, [
                      PreviewContent({ attachment: previewAttachment.value }),
                    ]),
                  ],
                ),
              ],
            )
          : null;

      const composerNode = showComposer()
        ? h("div", { class: "ui-crsc__composer" }, [
            menuShown.value
              ? h(
                  "ul",
                  { class: "ui-crsc__menu", role: "listbox", id: menuId, "aria-label": "Agents" },
                  options.value.map((agent, index) =>
                    h(
                      "li",
                      {
                        key: agent.id,
                        class: "ui-crsc__option",
                        role: "option",
                        "aria-selected": index === measuredOption.value,
                        onPointerdown: (event: PointerEvent) => {
                          event.preventDefault();
                          choose(agent);
                        },
                        onPointerenter: () => {
                          activeOption.value = index;
                        },
                      },
                      [
                        h(Mark, {
                          agentIndex: agentIndex(agent.id),
                          color: PALETTE[agentIndex(agent.id) % PALETTE.length],
                          avatar: agent.avatar,
                        }),
                        h("span", { dir: "auto" }, agent.name),
                        agent.model
                          ? h("span", { class: "ui-crsc__option-model" }, agent.model)
                          : null,
                      ],
                    ),
                  ),
                )
              : null,
            h(
              "div",
              {
                class: "ui-crsc__write",
                onClick: () => fieldEl()?.focus(),
              },
              [
                replyMessage.value
                  ? h("div", { class: "ui-crsc__quote ui-crsc__quote--draft" }, [
                      h("span", { class: "ui-crsc__quote-name", dir: "auto" }, [
                        h("span", { class: "ui-crsc__quote-to" }, "to"),
                        h(Mark, {
                          agentIndex: agentIndex(replyMessage.value.from),
                          you: replyMessage.value.from === "you",
                          color:
                            replyMessage.value.from === "you"
                              ? undefined
                              : PALETTE[agentIndex(replyMessage.value.from) % PALETTE.length],
                          avatar: agentOf(replyMessage.value.from)?.avatar,
                        }),
                        nameOf(replyMessage.value.from),
                        h(
                          Button,
                          {
                            unstyled: true,
                            type: "button",
                            className: "ui-crsc__unreply",
                            "aria-label": "Don't reply to this message",
                            onClick: (event: MouseEvent) => {
                              event.stopPropagation();
                              reply.value = null;
                            },
                          },
                          () => "×",
                        ),
                      ]),
                      h(
                        "span",
                        { class: "ui-crsc__quote-text", dir: "auto" },
                        replyMessage.value.text,
                      ),
                    ])
                  : null,
                h(Textarea, {
                  unstyled: true,
                  className: "ui-crsc__field",
                  rows: 1,
                  role: "combobox",
                  value: text.value,
                  placeholder: replyMessage.value
                    ? `Answer ${nameOf(replyMessage.value.from)}…`
                    : props.placeholder,
                  "aria-label": "Message the agents",
                  "aria-autocomplete": "list",
                  "aria-expanded": menuShown.value,
                  "aria-controls": menuId,
                  onInput: onFieldChange,
                  onBlur: () => {
                    menuOpen.value = false;
                  },
                  onKeydown: onFieldKeyDown,
                }),
                h("div", { class: "ui-crsc__tools" }, [
                  h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      className: "ui-crsc__at-btn",
                      "aria-label": "Name an agent",
                      "aria-expanded": menuShown.value,
                      onPointerdown: (event: PointerEvent) => event.preventDefault(),
                      onClick: () => {
                        fieldEl()?.focus();
                        menuQuery.value = "";
                        activeOption.value = 0;
                        menuOpen.value = !menuOpen.value;
                      },
                    },
                    () => "@",
                  ),
                  h("span", { class: "ui-crsc__for" }, [
                    named.value.length === 0
                      ? "to everyone"
                      : [
                          "to ",
                          named.value
                            .slice(0, named.value.length > RECIPIENT_CAP ? 2 : RECIPIENT_CAP)
                            .map((id) =>
                              h("span", { key: id, class: "ui-crsc__for-who" }, [
                                h(Mark, {
                                  agentIndex: agentIndex(id),
                                  color: PALETTE[agentIndex(id) % PALETTE.length],
                                  avatar: agentOf(id)?.avatar,
                                }),
                                nameOf(id),
                              ]),
                            ),
                          named.value.length > RECIPIENT_CAP
                            ? h(
                                "span",
                                {
                                  class: "ui-crsc__for-more",
                                  title: named.value.map(nameOf).join(", "),
                                },
                                `+${named.value.length - 2}`,
                              )
                            : null,
                        ],
                  ]),
                  h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      className: "ui-crsc__send",
                      "aria-label": "Send",
                      disabled: !text.value.trim(),
                      onClick: send,
                    },
                    () => SendIcon(),
                  ),
                ]),
              ],
            ),
          ])
        : null;

      const streamNode =
        props.messages.length === 0
          ? h(
              "p",
              { class: "ui-crsc__empty" },
              props.live ? "Waiting for the first message…" : "No messages in this run",
            )
          : h(
              "div",
              {
                class: "ui-crsc__stream",
                role: "log",
                "aria-label": props.title,
                "aria-live": props.live ? "polite" : undefined,
                onKeydown: onStreamKeyDown,
              },
              messageNodes,
            );

      return h(
        "div",
        {
          ref: rootRef,
          class: cn("ui-crsc", props.className, attrClass as string | undefined),
          "data-picking": keeps.value ? "" : undefined,
          onKeydown: onRootKeyDown,
          ...rest,
        },
        [
          h("div", { class: "ui-crsc__top" }, [
            h(
              "div",
              {
                class: "ui-crsc__tabs",
                role: "toolbar",
                tabindex: -1,
                "aria-label": toolbarLabel,
                "data-more": more.value || undefined,
                onKeydown: onTabsKeyDown,
              },
              tabNodes,
            ),
            props.live
              ? h("span", { class: "ui-crsc__live" }, [
                  h("span", { class: "ui-crsc__pulse", "aria-hidden": "true" }),
                  "Live",
                ])
              : null,
          ]),
          h("div", { class: "ui-crsc__panel" }, [
            h("div", { class: "ui-crsc__scroll", style: scrollStyle, onScroll }, [streamNode]),
            newCount.value > 0
              ? h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-crsc__new",
                    onClick: showLatest,
                  },
                  () => `${newCount.value} new ↓`,
                )
              : null,
            previewNode,
          ]),
          composerNode,
        ],
      );
    };
  },
});
