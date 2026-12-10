/* oxlint-disable jsx-a11y/no-noninteractive-element-to-interactive-role typescript/no-unnecessary-type-assertion react/jsx-no-undef typescript/no-redundant-type-constituents typescript/no-unsafe-type-assertion */

import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onSettled,
  untrack,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/collaboration-stream/collaboration-stream.css";
import { Button } from "@danzatsu/agent-ui-solid/button";
import { Textarea } from "@danzatsu/agent-ui-solid/textarea";

export type StreamKind = "ask" | "reply" | "handoff" | "share" | "question" | "spawn";

export interface StreamAgent {
  id: string;
  name: string;
  model?: string;
  avatar?: JSX.Element;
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
  icon?: JSX.Element;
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
  logos?: Record<string, JSX.Element>;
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

/**
 * A node handed in through props is one live DOM node; every slot that shows it needs
 * its own copy, the way a React element renders a fresh instance each time.
 */
function copyOf(element: JSX.Element): JSX.Element {
  return typeof Node !== "undefined" && element instanceof Node
    ? (element.cloneNode(true) as Node)
    : element;
}

function onActivate(action: () => void) {
  return (event: KeyboardEvent & { currentTarget: HTMLDivElement }): void => {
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
  avatar?: JSX.Element;
}) {
  const bits = (): number =>
    props.you
      ? ALL_PIXELS
      : (PIXEL_MASKS[props.agentIndex % PIXEL_MASKS.length] ?? PIXEL_MASKS[0]!);
  return (
    <Show
      when={props.avatar}
      fallback={
        <span
          class="ui-crsc__mark"
          data-you={props.you ? "" : undefined}
          data-busy={props.busy ? "" : undefined}
          aria-hidden="true"
          style={props.color ? withVars({ "--ui-crsc-c": props.color }) : undefined}
        >
          <For each={PIXEL_CELLS}>
            {(pixel) => (
              <i
                data-on={bits() & pixel.bit ? "" : undefined}
                style={{ "animation-delay": `${pixel.delay}ms` }}
              />
            )}
          </For>
        </span>
      }
    >
      {(avatar) => (
        <span class="ui-crsc__logo" data-busy={props.busy ? "" : undefined} aria-hidden="true">
          {copyOf(avatar())}
        </span>
      )}
    </Show>
  );
}

function ToolIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path
        d="M3.8 3.6 1.6 6l2.2 2.4M8.2 3.6 10.4 6 8.2 8.4"
        stroke="currentColor"
        stroke-width="1.3"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <path
        d="M6.9 2.8 5.1 9.2"
        stroke="currentColor"
        stroke-width="1.3"
        stroke-linecap="round"
        opacity="0.5"
      />
    </svg>
  );
}

function TableIcon() {
  return (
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
  );
}

function DocIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path
        d="M3.3 1h3.9L10 3.8v6.4c0 .72-.58 1.3-1.3 1.3H3.3c-.72 0-1.3-.58-1.3-1.3V2.3C2 1.58 2.58 1 3.3 1Z"
        fill="currentColor"
        opacity="0.45"
      />
      <path d="M7.2 1v1.8c0 .55.45 1 1 1H10Z" fill="currentColor" />
      <path
        d="M3.6 6h4.8M3.6 7.6h4.8M3.6 9.2h3.2"
        stroke="currentColor"
        stroke-width="1"
        stroke-linecap="round"
      />
    </svg>
  );
}

function FolderIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path
        d="M1.6 3.3c0-.5.4-.9.9-.9h2c.31 0 .6.16.77.43l.46.72h3.67c.5 0 .9.4.9.9v4.25c0 .5-.4.9-.9.9H2.5c-.5 0-.9-.4-.9-.9V3.3Z"
        fill="currentColor"
        opacity="0.45"
      />
      <path d="M1.6 5.1h8.8" stroke="currentColor" stroke-width="1" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M4.6 4.6 11.4 11.4M11.4 4.6 4.6 11.4"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
      />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 5.5V19"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <path
        d="M18 11C18 11 13.5811 5.00001 12 5C10.4188 4.99999 6 11 6 11"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  );
}

function LinkIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path
        d="M5.2 7.6 4.4 8.4a1.9 1.9 0 0 1-2.7-2.7l1.6-1.6a1.9 1.9 0 0 1 2.7 0"
        stroke="currentColor"
        stroke-width="1.3"
        stroke-linecap="round"
        opacity="0.5"
      />
      <path
        d="M6.8 4.4l.8-.8a1.9 1.9 0 0 1 2.7 2.7L8.7 7.9a1.9 1.9 0 0 1-2.7 0"
        stroke="currentColor"
        stroke-width="1.3"
        stroke-linecap="round"
      />
    </svg>
  );
}

function AttachmentIcon(props: { attachment: StreamAttachment }) {
  return (
    <>
      {props.attachment.kind?.toLowerCase() === "link" ? (
        <LinkIcon />
      ) : attachmentKind(props.attachment) === "table" ? (
        <TableIcon />
      ) : attachmentKind(props.attachment) === "folder" ? (
        <FolderIcon />
      ) : attachmentKind(props.attachment) === "doc" ? (
        <DocIcon />
      ) : (
        <ToolIcon />
      )}
    </>
  );
}

function PreviewContent(props: { attachment: StreamAttachment }) {
  const kind = (): AttachmentKind => attachmentKind(props.attachment);
  const text = (): string => props.attachment.preview?.trim() ?? "";
  const table = (): { head: string[] | undefined; rows: string[][] } => {
    const [head, ...rows] = text()
      .split(/\r?\n/)
      .map((line) => line.split(","));
    return { head, rows };
  };
  const docRows = (): string[] =>
    text()
      .split(/\r?\n/)
      .filter((line, index, all) => line || !(all[index - 1] ?? "").startsWith("#"));
  return (
    <>
      {!text() ? (
        <p class="ui-crsc__window-empty">{`No preview for ${props.attachment.label}`}</p>
      ) : kind() === "table" ? (
        <table class="ui-crsc__sheet">
          {table().head ? (
            <thead>
              <tr>
                <For each={table().head}>{(cell) => <th>{cell}</th>}</For>
              </tr>
            </thead>
          ) : null}
          <tbody>
            <For each={table().rows}>
              {(row) => (
                <tr>
                  <For each={row}>{(cell) => <td>{cell}</td>}</For>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      ) : kind() === "folder" ? (
        <ul class="ui-crsc__tree">
          <For each={text().split(/\r?\n/)}>
            {(line) => (
              <li>
                {line.endsWith("/") ? <FolderIcon /> : <DocIcon />}
                {line}
              </li>
            )}
          </For>
        </ul>
      ) : /\.md$/i.test(props.attachment.label) ? (
        <div class="ui-crsc__doc">
          <For each={docRows()}>
            {(row) => {
              const heading = /^#{1,3}\s+(.*)$/.exec(row);
              return heading ? (
                <p class="ui-crsc__doc-h">{heading[1]}</p>
              ) : (
                <p>{row || "\u00A0"}</p>
              );
            }}
          </For>
        </div>
      ) : (
        <pre
          class="ui-crsc__doc"
          data-code={
            CODE_LABEL.test(props.attachment.label) || props.attachment.kind === "tool"
              ? ""
              : undefined
          }
        >
          {text()}
        </pre>
      )}
    </>
  );
}

function renderWithLogos(text: string, logos?: Record<string, JSX.Element>): JSX.Element {
  const names = logos ? Object.keys(logos).filter(Boolean) : [];
  if (names.length === 0) return text;
  const sorted = [...names].toSorted((left, right) => right.length - left.length);
  const pattern = new RegExp(`(${sorted.map(escapeRegExp).join("|")})`, "g");
  return text.split(pattern).map((part) => {
    const logo = logos?.[part];
    if (!logo) return part;
    return (
      <span class="ui-crsc__co">
        <span class="ui-crsc__co-logo" aria-hidden="true">
          {copyOf(logo)}
        </span>
        {part}
      </span>
    );
  });
}

/* oxlint-disable jsx-a11y/no-noninteractive-element-to-interactive-role -- the agent menu is a listbox of options */
export function CollaborationStream(props: CollaborationStreamProps): JSX.Element {
  const live = (): boolean => (props.live === undefined ? false : props.live);
  const placeholder = (): string =>
    props.placeholder === undefined ? DEFAULT_PLACEHOLDER : props.placeholder;
  const maxHeight = (): number => (props.maxHeight === undefined ? 520 : props.maxHeight);
  const title = (): string => (props.title === undefined ? "Agent chat" : props.title);

  const [picked, setPicked] = useChange<string | null>(
    () => props.selected,
    null,
    props.onSelectedChange,
  );
  const [activeAgent, setActiveAgent] = useChange<string | null>(
    () => props.focusAgent,
    null,
    props.onFocusAgentChange,
  );

  const [text, setText] = createSignal("");
  const [reply, setReply] = createSignal<string | null>(null);
  const [menuOpen, setMenuOpen] = createSignal(false);
  const [menuQuery, setMenuQuery] = createSignal("");
  const [activeOption, setActiveOption] = createSignal(0);
  const [preview, setPreview] = createSignal<{ messageId: string; index: number } | null>(null);
  const [fresh, setFresh] = createSignal<ReadonlySet<string>>(new Set());
  const [flash, setFlash] = createSignal<string | null>(null);
  const [more, setMore] = createSignal<"" | "start" | "end" | "both">("");
  const [newCount, setNewCount] = createSignal(0);
  const [focusedId, setFocusedId] = createSignal<string | null>(null);
  const [tabFocus, setTabFocus] = createSignal<string | null>(null);
  let bottom = true;

  const menuId = createUniqueId();
  let rootEl: HTMLDivElement | undefined;
  let tabsEl: HTMLDivElement | undefined;
  let streamEl: HTMLDivElement | undefined;
  let scrollEl: HTMLDivElement | undefined;
  let fieldEl: HTMLTextAreaElement | undefined;
  let windowEl: HTMLDivElement | undefined;
  let previewTrigger: HTMLElement | undefined;
  const itemNodes = new Map<string, HTMLElement>();
  let seen: Set<string> | null = null;
  let previousLength = untrack(() => props.messages.length);
  let timers: number[] = [];

  const later = (run: () => void, ms: number): void => {
    const id = window.setTimeout(() => {
      timers = timers.filter((timer) => timer !== id);
      run();
    }, ms);
    timers.push(id);
  };

  onSettled(() => () => {
    for (const timer of timers) window.clearTimeout(timer);
    timers = [];
  });

  const agentIndexOf = (id: string): number => {
    const index = props.agents.findIndex((agent) => agent.id === id);
    return index === -1 ? 0 : index;
  };

  const agentOf = (id: string): StreamAgent | undefined =>
    props.agents.find((agent) => agent.id === id);

  const nameOf = (id: string): string => {
    if (id === "you") return "You";
    if (id === "all") return "everyone";
    return agentOf(id)?.name ?? id;
  };

  const showComposer = (): boolean => props.onSend !== undefined;

  const shown = createMemo<StreamMessage[]>(() => {
    const active = activeAgent();
    if (active === null) return props.messages;
    return props.messages.filter(
      (message) => message.from === active || toList(message.to).includes(active),
    );
  });

  const tabs = createMemo<
    Array<{ id: string | null; label: string; agent: StreamAgent | undefined }>
  >(() => {
    const present: string[] = [];
    for (const message of props.messages) {
      if (message.kind === "spawn" || present.includes(message.from)) continue;
      if (message.from === "you" || props.agents.some((entry) => entry.id === message.from)) {
        present.push(message.from);
      }
    }
    return [
      { id: null as string | null, label: "Everyone", agent: undefined as StreamAgent | undefined },
      ...present.map((id) => ({
        id: id as string | null,
        label: id === "you" ? "You" : (props.agents.find((entry) => entry.id === id)?.name ?? id),
        agent: props.agents.find((entry) => entry.id === id),
      })),
    ];
  });

  const selectedId = createMemo<string | null>(() => {
    const current = picked();
    return current !== null && props.messages.some((message) => message.id === current)
      ? current
      : null;
  });
  const keeps = (): boolean => selectedId() !== null || activeAgent() !== null;
  const keepsMessage = (message: StreamMessage): boolean => {
    const selected = selectedId();
    if (selected !== null) return message.id === selected;
    const active = activeAgent();
    if (active === null) return true;
    return (
      message.from === active ||
      toList(message.to).includes(active) ||
      (toList(message.to).includes("all") && message.from !== active)
    );
  };

  const answered = createMemo<Set<string>>(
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

  const rovingId = createMemo<string | null>(() => {
    const focused = focusedId();
    if (focused !== null && props.messages.some((message) => message.id === focused)) {
      return focused;
    }
    return shown()[shown().length - 1]?.id ?? null;
  });

  const previewMessage = createMemo<StreamMessage | undefined>(() => {
    const current = preview();
    return current ? props.messages.find((message) => message.id === current.messageId) : undefined;
  });
  const previewAttachment = createMemo<StreamAttachment | undefined>(() => {
    const current = preview();
    if (!current) return undefined;
    return previewMessage()?.attachments?.[current.index];
  });

  const replyMessage = createMemo<StreamMessage | undefined>(() => {
    const current = reply();
    return current ? props.messages.find((message) => message.id === current) : undefined;
  });

  const named = createMemo<string[]>(() => {
    const ids = new Set<string>();
    const replyTurn = replyMessage();
    if (replyTurn) ids.add(replyTurn.from);
    for (const agent of [...props.agents]
      .toSorted((a, b) => b.name.length - a.name.length)
      .filter((entry) => text().toLowerCase().includes(`@${entry.name.toLowerCase()}`))) {
      ids.add(agent.id);
    }
    ids.delete("you");
    return [...ids];
  });

  const options = createMemo<StreamAgent[]>(() => {
    const query = menuQuery().trim().toLowerCase();
    if (!query) return props.agents.slice(0, 6);
    return props.agents.filter((agent) => agent.name.toLowerCase().includes(query)).slice(0, 6);
  });

  const measuredOption = (): number =>
    Math.min(Math.max(activeOption(), 0), Math.max(options().length - 1, 0));
  const menuShown = (): boolean => menuOpen() && options().length > 0;

  const pick = (id: string | null): void => {
    if (id !== null) {
      setFocusedId(id);
      setActiveAgent(null);
    }
    setPicked(picked() === id ? null : id);
  };

  const startReply = (id: string): void => {
    setReply(id);
    setPicked(null);
    requestAnimationFrame(() => fieldEl?.focus());
  };

  const jumpTo = (id: string): void => {
    const element = itemNodes.get(id);
    element?.scrollIntoView({ block: "nearest", behavior: calmMotion() ? "auto" : "smooth" });
    setFocusedId(id);
    setFlash(id);
    later(() => setFlash((current) => (current === id ? null : current)), FLASH_MS);
  };

  const openPreview = (messageId: string, index: number, trigger: HTMLElement): void => {
    previewTrigger = trigger;
    setPreview({ messageId, index });
  };

  const closePreview = (): void => {
    setPreview(null);
  };

  const showLatest = (): void => {
    const element = scrollEl;
    if (!element) return;
    element.scrollTo({
      top: element.scrollHeight,
      behavior: calmMotion() ? "auto" : "smooth",
    });
    setNewCount(0);
  };

  const onScroll = (): void => {
    const element = scrollEl;
    if (!element) return;
    const atBottom = element.scrollHeight - element.scrollTop - element.clientHeight < 24;
    bottom = atBottom;
    if (atBottom) setNewCount(0);
  };

  createEffect(
    () => props.messages,
    (messages) => {
      const ids = messages.map((message) => message.id);
      if (seen === null) {
        seen = new Set(ids);
        return;
      }
      const added = ids.filter((id) => !seen?.has(id));
      for (const id of ids) seen.add(id);
      if (added.length === 0) return;
      setFresh(new Set(added));
      later(() => setFresh(new Set()), FRESH_MS);
    },
  );

  createEffect(
    () => props.messages.at(-1)?.typing,
    (lastTyping) => {
      const element = scrollEl;
      if (element && lastTyping !== undefined && bottom) {
        element.scrollTop = element.scrollHeight;
      }
    },
  );

  createEffect(
    () => props.messages.length,
    (length) => {
      const element = scrollEl;
      const added = length - previousLength;
      previousLength = length;
      if (!element) return;
      if (bottom) {
        element.scrollTo({
          top: element.scrollHeight,
          behavior: calmMotion() || added <= 0 ? "auto" : "smooth",
        });
      } else if (added > 0) {
        setNewCount((count) => count + added);
      }
    },
  );

  const measureTabs = (): void => {
    const element = tabsEl;
    if (!element) return;
    const start = element.scrollLeft > 2;
    const end = element.scrollLeft + element.clientWidth < element.scrollWidth - 2;
    setMore(start && end ? "both" : start ? "start" : end ? "end" : "");
  };

  onSettled(() => {
    measureTabs();
    const element = tabsEl;
    if (!element) return undefined;
    const observer = new ResizeObserver(measureTabs);
    observer.observe(element);
    element.addEventListener("scroll", measureTabs, { passive: true });
    return () => {
      observer.disconnect();
      element.removeEventListener("scroll", measureTabs);
    };
  });

  createEffect(
    () => preview(),
    (current) => {
      if (!current) return;
      const element = windowEl;
      const trigger = previewTrigger;
      element?.querySelector<HTMLElement>(".ui-crsc__preview-close")?.focus();
      const onKey = (event: KeyboardEvent) => {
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
        const at = items.findIndex((item) => item === active);
        if (at === -1) return;
        if (event.shiftKey ? at <= 0 : at === items.length - 1) {
          event.preventDefault();
          items[event.shiftKey ? items.length - 1 : 0]?.focus();
        }
      };
      document.addEventListener("keydown", onKey, true);
      return () => {
        document.removeEventListener("keydown", onKey, true);
        trigger?.focus();
      };
    },
  );

  createEffect(
    () => [keeps(), selectedId()] as const,
    ([keepsNow, selected]) => {
      if (!keepsNow) return;
      const onPointerDown = (event: PointerEvent): void => {
        const target = event.target;
        if (!(target instanceof Node)) return;
        if (windowEl?.contains(target)) return;
        if (selected !== null && !itemNodes.get(selected)?.contains(target)) {
          setPicked(null);
        }
        if (rootEl && !rootEl.contains(target)) setActiveAgent(null);
      };
      document.addEventListener("pointerdown", onPointerDown);
      return () => document.removeEventListener("pointerdown", onPointerDown);
    },
  );

  const onTabsKeyDown = (event: KeyboardEvent & { currentTarget: HTMLDivElement }): void => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const buttons = Array.from(tabsEl?.querySelectorAll<HTMLButtonElement>(".ui-crsc__tab") ?? []);
    const active = document.activeElement;
    const current = buttons.findIndex((button) => button === active);
    if (current === -1) return;
    const rtl = tabsEl ? getComputedStyle(tabsEl).direction === "rtl" : false;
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
  };

  const onStreamKeyDown = (event: KeyboardEvent & { currentTarget: HTMLDivElement }): void => {
    const items = Array.from(
      streamEl?.querySelectorAll<HTMLElement>(".ui-crsc__msg, .ui-crsc__system") ?? [],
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

  const onRootKeyDown = (event: KeyboardEvent & { currentTarget: HTMLDivElement }): void => {
    if (event.key !== "Escape") return;
    if (preview()) return;
    if (menuOpen()) return;
    if (reply()) {
      setReply(null);
      return;
    }
    if (picked() !== null) {
      setPicked(null);
      return;
    }
    if (activeAgent() !== null) setActiveAgent(null);
  };

  const openMenu = (query = ""): void => {
    setMenuQuery(query);
    setActiveOption(0);
    setMenuOpen(true);
  };

  const choose = (agent: StreamAgent): void => {
    setMenuOpen(false);
    setMenuQuery("");
    const element = fieldEl;
    const caret = element?.selectionStart ?? text().length;
    const before = text().slice(0, caret);
    const after = text().slice(caret);
    const token = /@[^\s@]*$/.exec(before);
    const prefix = token
      ? before.replace(/@[^\s@]*$/, `@${agent.name} `)
      : `${before}${before && !/\s$/.test(before) ? " " : ""}@${agent.name} `;
    const next = prefix + after;
    setText(next);
    requestAnimationFrame(() => {
      element?.focus();
      element?.setSelectionRange(prefix.length, prefix.length);
    });
  };

  const onFieldChange = (event: InputEvent & { currentTarget: HTMLTextAreaElement }): void => {
    const element = event.currentTarget;
    const next = element.value;
    setText(next);
    const caret = element.selectionStart ?? next.length;
    const head = next.slice(0, caret);
    if (/(^|\s)@[^\s@]*$/.test(head)) openMenu(/(^|\s)@([^\s@]*)$/.exec(head)?.[2] ?? "");
    else if (menuOpen()) setMenuOpen(false);
  };

  const send = (): void => {
    const body = text().trim();
    const onSend = props.onSend;
    if (!body || !onSend) return;
    const targets = named();
    const replyTo = reply();
    onSend({
      text: body,
      to: targets.length > 0 ? targets : ["all"],
      ...(replyTo ? { replyTo } : {}),
    });
    setText("");
    setReply(null);
    setMenuOpen(false);
  };

  const onFieldKeyDown = (event: KeyboardEvent & { currentTarget: HTMLTextAreaElement }): void => {
    if (menuShown()) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : -1;
        const length = Math.max(options().length, 1);
        setActiveOption((measuredOption() + step + length) % length);
        return;
      }
      if (event.key === "Home" || event.key === "End") {
        event.preventDefault();
        setActiveOption(event.key === "Home" ? 0 : Math.max(options().length - 1, 0));
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        const option = options()[measuredOption()];
        if (option) {
          event.preventDefault();
          choose(option);
          return;
        }
      }
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setMenuOpen(false);
        return;
      }
    }
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      send();
      return;
    }
    if (event.key === "Escape" && reply()) {
      event.preventDefault();
      event.stopPropagation();
      setReply(null);
    }
  };

  const toolbarLabel = (): string =>
    `${title()}${props.task ? `: ${props.task}` : ""} – show messages of`;
  const scrollStyle = (): JSX.CSSProperties =>
    showComposer() ? { height: `${maxHeight()}px` } : { "max-height": `${maxHeight()}px` };

  const previewOpen = createMemo<
    { message: StreamMessage; attachment: StreamAttachment } | undefined
  >(() => {
    const message = previewMessage();
    const attachment = previewAttachment();
    if (!message || !attachment) return undefined;
    return { message, attachment };
  });

  return (
    <div
      ref={(node) => {
        rootEl = node;
      }}
      class={cn("ui-crsc", props.className)}
      data-picking={keeps() ? "" : undefined}
      onKeyDown={onRootKeyDown}
    >
      <div class="ui-crsc__top">
        <div
          ref={(node) => {
            tabsEl = node;
          }}
          class="ui-crsc__tabs"
          role="toolbar"
          tabindex={-1}
          aria-label={toolbarLabel()}
          data-more={more() || undefined}
          onKeyDown={onTabsKeyDown}
        >
          <For each={tabs()} keyed={(tab) => tab.id ?? "everyone"}>
            {(tab) => {
              const pressed = (): boolean => activeAgent() === tab().id;
              const index = (): number => {
                const agent = tab().agent;
                return agent ? agentIndexOf(agent.id) : 0;
              };
              const color = (): string | undefined => {
                const agent = tab().agent;
                return agent ? PALETTE[agentIndexOf(agent.id) % PALETTE.length] : undefined;
              };
              const title = (): string | undefined => {
                const agent = tab().agent;
                if (agent) return [agent.name, agent.model].filter(Boolean).join(" · ");
                return tab().id === "you" ? "You" : undefined;
              };
              return (
                <Button
                  unstyled
                  type="button"
                  class="ui-crsc__tab"
                  aria-pressed={pressed() ? "true" : "false"}
                  tabindex={tabFocus() === tab().id ? 0 : -1}
                  title={title()}
                  onFocusIn={() => setTabFocus(tab().id)}
                  onClick={() => {
                    setPicked(null);
                    setActiveAgent(
                      tab().id === null ? null : activeAgent() === tab().id ? null : tab().id,
                    );
                  }}
                >
                  {tab().id !== null ? (
                    <Mark
                      agentIndex={index()}
                      you={tab().id === "you"}
                      color={color()}
                      avatar={tab().agent?.avatar}
                    />
                  ) : null}
                  {tab().id === null ? (
                    tab().label
                  ) : (
                    <span class="ui-crsc__tab-name" dir="auto">
                      {tab().label}
                    </span>
                  )}
                </Button>
              );
            }}
          </For>
        </div>
        {live() ? (
          <span class="ui-crsc__live">
            <span class="ui-crsc__pulse" aria-hidden="true" />
            Live
          </span>
        ) : null}
      </div>

      <div class="ui-crsc__panel">
        <div
          ref={(node) => {
            scrollEl = node;
          }}
          class="ui-crsc__scroll"
          style={scrollStyle()}
          onScroll={onScroll}
        >
          {props.messages.length === 0 ? (
            <p class="ui-crsc__empty">
              {live() ? "Waiting for the first message…" : "No messages in this run"}
            </p>
          ) : (
            <div
              ref={(node) => {
                streamEl = node;
              }}
              class="ui-crsc__stream"
              role="log"
              aria-label={title()}
              aria-live={live() ? "polite" : undefined}
              onKeyDown={onStreamKeyDown}
            >
              <For each={shown()} keyed={(entry) => entry.id}>
                {(message, index) => {
                  const previous = (): StreamMessage | undefined => shown()[index() - 1];
                  const same = (): boolean => {
                    const prev = previous();
                    if (!prev) return false;
                    return (
                      prev.kind !== "spawn" &&
                      message().kind !== "spawn" &&
                      prev.from === message().from &&
                      sameTo(prev.to, message().to) &&
                      !prev.typing
                    );
                  };
                  const fromName = (): string => nameOf(message().from);
                  const recipients = (): string[] => toList(message().to);
                  const recipientNames = (): string => recipients().map(nameOf).join(", ");
                  const isPicked = (): boolean => picked() === message().id;
                  const attention = (): boolean =>
                    message().kind === "question" &&
                    !message().typing &&
                    recipients().includes("you") &&
                    !answered().has(message().id);
                  const isRetained = (): boolean => keeps() && keepsMessage(message());
                  const isFresh = (): boolean => fresh().has(message().id);
                  const isFlash = (): boolean => flash() === message().id;
                  const at = (): string => stampOf(message().at);
                  const quoted = (): StreamMessage | undefined =>
                    message().replyTo
                      ? props.messages.find((entry) => entry.id === message().replyTo)
                      : undefined;
                  const quoteAbove = (): boolean => {
                    const turn = quoted();
                    return turn !== undefined && previous()?.id === turn.id;
                  };
                  const showQuote = (): boolean => quoted() !== undefined && !quoteAbove();
                  const plainQuote = (): boolean => quoted() === undefined && !same();
                  const quotePrefix = (): boolean => {
                    const turn = quoted();
                    return turn !== undefined && recipients().includes(turn.from);
                  };
                  const quoteFrom = (): string => quoted()?.from ?? "";
                  const register = (element: HTMLElement | undefined): void => {
                    if (element) itemNodes.set(message().id, element);
                    else itemNodes.delete(message().id);
                  };

                  if (message().kind === "spawn" && recipients().length === 1) {
                    return (
                      <div
                        ref={register}
                        tabindex={rovingId() === message().id ? 0 : -1}
                        class="ui-crsc__system"
                        data-stream-id={message().id}
                        data-same={same() ? "" : undefined}
                        data-fresh={isFresh() ? "" : undefined}
                        data-kept={isRetained() ? "" : undefined}
                        aria-label={`${fromName()} started ${recipientNames()}: ${message().text}`}
                        onFocusIn={(event) => {
                          if (event.target === event.currentTarget) setFocusedId(message().id);
                        }}
                        onClick={() => pick(message().id)}
                        onKeyDown={onActivate(() => pick(message().id))}
                      >
                        <span class="ui-crsc__system-text" dir="auto" title={message().text}>
                          {`${fromName()} started`}
                          <span class="ui-crsc__system-name">{recipientNames()}</span>
                        </span>
                      </div>
                    );
                  }

                  return (
                    <div
                      ref={register}
                      tabindex={rovingId() === message().id ? 0 : -1}
                      class="ui-crsc__msg"
                      data-stream-id={message().id}
                      data-you={message().from === "you" ? "" : undefined}
                      data-typing={message().typing ? "" : undefined}
                      data-selected={isPicked() ? "" : undefined}
                      aria-current={isPicked() ? "true" : undefined}
                      data-same={same() ? "" : undefined}
                      data-fresh={isFresh() ? "" : undefined}
                      data-kept={isRetained() ? "" : undefined}
                      data-flash={isFlash() ? "" : undefined}
                      aria-label={
                        message().typing
                          ? `${fromName()} to ${recipientNames()}${at() ? `, ${at()}` : ""}: writing…`
                          : `${fromName()} to ${recipientNames()}${at() ? `, ${at()}` : ""}: ${message().text}`
                      }
                      onFocusIn={(event) => {
                        if (event.target === event.currentTarget) setFocusedId(message().id);
                      }}
                      onClick={() => {
                        const opening = picked() !== message().id;
                        pick(message().id);
                        if (opening && message().details) {
                          later(() => {
                            itemNodes
                              .get(message().id)
                              ?.querySelector(".ui-crsc__more")
                              ?.scrollIntoView({
                                block: "nearest",
                                behavior: calmMotion() ? "auto" : "smooth",
                              });
                          }, 340);
                        }
                      }}
                      onKeyDown={onActivate(() => pick(message().id))}
                    >
                      {!same() ? (
                        <span class="ui-crsc__side">
                          <Mark
                            agentIndex={agentIndexOf(message().from)}
                            you={message().from === "you"}
                            busy={message().typing}
                            color={
                              message().from === "you"
                                ? undefined
                                : PALETTE[agentIndexOf(message().from) % PALETTE.length]
                            }
                            avatar={agentOf(message().from)?.avatar}
                          />
                        </span>
                      ) : null}
                      <div class="ui-crsc__body">
                        {!same() ? (
                          <div class="ui-crsc__head">
                            <span class="ui-crsc__from" dir="auto">
                              {fromName()}
                            </span>
                            {message().kind === "handoff" ? (
                              <span class="ui-crsc__tag">Handoff</span>
                            ) : null}
                            {attention() ? <span class="ui-crsc__needs">Needs you</span> : null}
                            {attention() && showComposer() ? (
                              <Button
                                unstyled
                                type="button"
                                class="ui-crsc__reply"
                                tabindex={rovingId() === message().id ? 0 : -1}
                                aria-label={`Reply to ${fromName()}`}
                                onPointerDown={(event) => event.stopPropagation()}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  startReply(message().id);
                                }}
                              >
                                Reply
                              </Button>
                            ) : null}
                            {at() && !message().typing ? (
                              <span class="ui-crsc__at">{at()}</span>
                            ) : null}
                          </div>
                        ) : null}

                        {showQuote() ? (
                          <Button
                            unstyled
                            type="button"
                            class="ui-crsc__quote"
                            tabindex={-1}
                            aria-label={`Replying to ${nameOf(quoteFrom())}: ${quoted()?.text ?? ""} – show it`}
                            onClick={(event) => {
                              event.stopPropagation();
                              const turn = quoted();
                              if (turn) jumpTo(turn.id);
                            }}
                          >
                            <span class="ui-crsc__quote-name" dir="auto">
                              {quotePrefix() ? <span class="ui-crsc__quote-to">to</span> : null}
                              <Mark
                                agentIndex={agentIndexOf(quoteFrom())}
                                you={quoteFrom() === "you"}
                                color={
                                  quoteFrom() === "you"
                                    ? undefined
                                    : PALETTE[agentIndexOf(quoteFrom()) % PALETTE.length]
                                }
                                avatar={agentOf(quoteFrom())?.avatar}
                              />
                              {nameOf(quoteFrom())}
                            </span>
                            <span class="ui-crsc__quote-text" dir="auto">
                              {quoted()?.text}
                            </span>
                          </Button>
                        ) : plainQuote() ? (
                          <span class="ui-crsc__quote" data-only="">
                            <span class="ui-crsc__quote-name" dir="auto">
                              <span class="ui-crsc__quote-to">to</span>
                              {recipients().includes("all") ? (
                                "Everyone"
                              ) : (
                                <For
                                  each={recipients().slice(
                                    0,
                                    recipients().length > RECIPIENT_CAP ? 2 : RECIPIENT_CAP,
                                  )}
                                >
                                  {(id) => (
                                    <span class="ui-crsc__quote-who">
                                      <Mark
                                        agentIndex={agentIndexOf(id)}
                                        you={id === "you"}
                                        color={
                                          id === "you"
                                            ? undefined
                                            : PALETTE[agentIndexOf(id) % PALETTE.length]
                                        }
                                        avatar={agentOf(id)?.avatar}
                                      />
                                      {nameOf(id)}
                                    </span>
                                  )}
                                </For>
                              )}
                              {recipients().length > RECIPIENT_CAP &&
                              !recipients().includes("all") ? (
                                <span
                                  class="ui-crsc__quote-more"
                                  title={recipients().map(nameOf).join(", ")}
                                >
                                  {`+${recipients().length - 2}`}
                                </span>
                              ) : null}
                            </span>
                          </span>
                        ) : null}

                        {message().typing ? (
                          <span class="ui-crsc__shimmer" data-text="Writing…">
                            Writing…
                          </span>
                        ) : (
                          <p class="ui-crsc__text" dir="auto">
                            {renderWithLogos(message().text, props.logos)}
                          </p>
                        )}

                        {!message().typing && message().attachments?.length ? (
                          <div class="ui-crsc__files" dir="auto">
                            <For
                              each={message().attachments}
                              keyed={(attachment) => attachment.label}
                            >
                              {(attachment, slot) => (
                                <Button
                                  unstyled
                                  type="button"
                                  class="ui-crsc__file"
                                  title={attachment().label}
                                  aria-label={`Open ${attachment().label}`}
                                  aria-haspopup="dialog"
                                  tabindex={rovingId() === message().id ? 0 : -1}
                                  onKeyDown={(event) => event.stopPropagation()}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    openPreview(message().id, slot(), event.currentTarget);
                                  }}
                                >
                                  <AttachmentIcon attachment={attachment()} />
                                  <span class="ui-crsc__file-name" dir="auto">
                                    {attachment().kind === "link" || attachment().kind === "tool"
                                      ? attachment().label
                                      : shortLabel(attachment().label)}
                                  </span>
                                </Button>
                              )}
                            </For>
                          </div>
                        ) : null}
                      </div>

                      {message().details ? (
                        <div
                          class="ui-crsc__more"
                          inert={!isPicked()}
                          data-open={isPicked() ? "" : undefined}
                        >
                          <div
                            class="ui-crsc__card"
                            onClick={(event) => event.stopPropagation()}
                            onKeyDown={(event) => event.stopPropagation()}
                          >
                            {message().details?.facts?.length ? (
                              <dl class="ui-crsc__facts">
                                <For
                                  each={message().details?.facts ?? []}
                                  keyed={(fact) => fact.label}
                                >
                                  {(fact) => (
                                    <div>
                                      <dt>{fact().label}</dt>
                                      <dd>{fact().value}</dd>
                                    </div>
                                  )}
                                </For>
                              </dl>
                            ) : null}
                            {message().details?.items?.length ? (
                              <ul class="ui-crsc__items">
                                <For
                                  each={message().details?.items ?? []}
                                  keyed={(entry) =>
                                    typeof entry === "string" ? entry : entry.label
                                  }
                                >
                                  {(raw) => {
                                    const item = (): StreamDetailItem => {
                                      const entry = raw();
                                      return typeof entry === "string" ? { label: entry } : entry;
                                    };
                                    return (
                                      <li class="ui-crsc__item">
                                        <span class="ui-crsc__tile" aria-hidden="true">
                                          {item().icon ? (
                                            copyOf(item().icon)
                                          ) : (
                                            <span class="ui-crsc__tile-dot" />
                                          )}
                                        </span>
                                        <span
                                          class="ui-crsc__item-label"
                                          dir="auto"
                                          title={item().label}
                                        >
                                          {item().label}
                                        </span>
                                        {item().detail ? (
                                          <span
                                            class="ui-crsc__item-detail"
                                            dir="auto"
                                            title={item().detail}
                                          >
                                            {item().detail}
                                          </span>
                                        ) : null}
                                      </li>
                                    );
                                  }}
                                </For>
                              </ul>
                            ) : null}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  );
                }}
              </For>
            </div>
          )}
        </div>

        {newCount() > 0 ? (
          <Button unstyled type="button" class="ui-crsc__new" onClick={showLatest}>
            {`${newCount()} new ↓`}
          </Button>
        ) : null}

        <Show when={previewOpen()}>
          {(open) => (
            <div
              class="ui-crsc__preview"
              onPointerDown={(event) => {
                if (event.target === event.currentTarget) closePreview();
              }}
            >
              <div
                ref={(node) => {
                  windowEl = node;
                }}
                class="ui-crsc__window"
                role="dialog"
                aria-modal="true"
                aria-label={open().attachment.label}
              >
                <div class="ui-crsc__window-head">
                  <span class="ui-crsc__window-icon">
                    <AttachmentIcon attachment={open().attachment} />
                  </span>
                  <span class="ui-crsc__window-title">
                    <span class="ui-crsc__window-name">{open().attachment.label}</span>
                    <span class="ui-crsc__window-meta">
                      <Mark
                        agentIndex={agentIndexOf(open().message.from)}
                        you={open().message.from === "you"}
                        color={
                          open().message.from === "you"
                            ? undefined
                            : PALETTE[agentIndexOf(open().message.from) % PALETTE.length]
                        }
                        avatar={agentOf(open().message.from)?.avatar}
                      />
                      {`${nameOf(open().message.from)}${stampOf(open().message.at) ? ` · ${stampOf(open().message.at)}` : ""}${open().attachment.meta ? ` · ${open().attachment.meta}` : ""}`}
                    </span>
                  </span>
                  <Button
                    unstyled
                    type="button"
                    class="ui-crsc__preview-close"
                    aria-label="Close preview"
                    onClick={closePreview}
                  >
                    <CloseIcon />
                  </Button>
                </div>
                <div class="ui-crsc__window-body" tabindex={0}>
                  <PreviewContent attachment={open().attachment} />
                </div>
              </div>
            </div>
          )}
        </Show>
      </div>

      {showComposer() ? (
        <div class="ui-crsc__composer">
          {menuShown() ? (
            <ul class="ui-crsc__menu" role="listbox" id={menuId} aria-label="Agents">
              <For each={options()} keyed={(agent) => agent.id}>
                {(agent, index) => (
                  <li
                    class="ui-crsc__option"
                    role="option"
                    aria-selected={index() === measuredOption() ? "true" : "false"}
                    onPointerDown={(event) => {
                      event.preventDefault();
                      choose(agent());
                    }}
                    onPointerEnter={() => setActiveOption(index())}
                  >
                    <Mark
                      agentIndex={agentIndexOf(agent().id)}
                      color={PALETTE[agentIndexOf(agent().id) % PALETTE.length]}
                      avatar={agent().avatar}
                    />
                    <span dir="auto">{agent().name}</span>
                    {agent().model ? (
                      <span class="ui-crsc__option-model">{agent().model}</span>
                    ) : null}
                  </li>
                )}
              </For>
            </ul>
          ) : null}
          {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events -- the write area only forwards clicks to the composer textarea, which is the keyboard target */}
          <div class="ui-crsc__write" onClick={() => fieldEl?.focus()}>
            <Show when={replyMessage()}>
              {(turn) => (
                <div class="ui-crsc__quote ui-crsc__quote--draft">
                  <span class="ui-crsc__quote-name" dir="auto">
                    <span class="ui-crsc__quote-to">to</span>
                    <Mark
                      agentIndex={agentIndexOf(turn().from)}
                      you={turn().from === "you"}
                      color={
                        turn().from === "you"
                          ? undefined
                          : PALETTE[agentIndexOf(turn().from) % PALETTE.length]
                      }
                      avatar={agentOf(turn().from)?.avatar}
                    />
                    {nameOf(turn().from)}
                    <Button
                      unstyled
                      type="button"
                      class="ui-crsc__unreply"
                      aria-label="Don't reply to this message"
                      onClick={(event) => {
                        event.stopPropagation();
                        setReply(null);
                      }}
                    >
                      ×
                    </Button>
                  </span>
                  <span class="ui-crsc__quote-text" dir="auto">
                    {turn().text}
                  </span>
                </div>
              )}
            </Show>
            <Textarea
              unstyled
              ref={(node) => {
                fieldEl = node;
              }}
              class="ui-crsc__field"
              rows={1}
              role="combobox"
              value={text()}
              placeholder={
                replyMessage() ? `Answer ${nameOf(replyMessage()?.from ?? "")}…` : placeholder()
              }
              aria-label="Message the agents"
              aria-autocomplete="list"
              aria-expanded={menuShown() ? "true" : "false"}
              aria-controls={menuId}
              onInput={onFieldChange}
              onFocusOut={() => setMenuOpen(false)}
              onKeyDown={onFieldKeyDown}
            />
            <div class="ui-crsc__tools">
              <Button
                unstyled
                type="button"
                class="ui-crsc__at-btn"
                aria-label="Name an agent"
                aria-expanded={menuShown() ? "true" : "false"}
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => {
                  fieldEl?.focus();
                  setMenuQuery("");
                  setActiveOption(0);
                  setMenuOpen(!menuOpen());
                }}
              >
                @
              </Button>
              <span class="ui-crsc__for">
                {named().length === 0 ? (
                  "to everyone"
                ) : (
                  <>
                    to{" "}
                    <For
                      each={named().slice(0, named().length > RECIPIENT_CAP ? 2 : RECIPIENT_CAP)}
                    >
                      {(id) => (
                        <span class="ui-crsc__for-who">
                          <Mark
                            agentIndex={agentIndexOf(id)}
                            color={PALETTE[agentIndexOf(id) % PALETTE.length]}
                            avatar={agentOf(id)?.avatar}
                          />
                          {nameOf(id)}
                        </span>
                      )}
                    </For>
                    {named().length > RECIPIENT_CAP ? (
                      <span class="ui-crsc__for-more" title={named().map(nameOf).join(", ")}>
                        {`+${named().length - 2}`}
                      </span>
                    ) : null}
                  </>
                )}
              </span>
              <Button
                unstyled
                type="button"
                class="ui-crsc__send"
                aria-label="Send"
                disabled={!text().trim()}
                onClick={send}
              >
                <SendIcon />
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
