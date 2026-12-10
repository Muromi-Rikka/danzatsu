"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/collaboration-stream/collaboration-stream.css";
import { Button } from "@danzatsu/agent-ui/button";
import { Textarea } from "@danzatsu/agent-ui/textarea";

export type StreamKind = "ask" | "reply" | "handoff" | "share" | "question" | "spawn";

export interface StreamAgent {
  id: string;
  name: string;
  model?: string;
  avatar?: ReactNode;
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
  icon?: ReactNode;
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
  logos?: Record<string, ReactNode>;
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
  return (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    action();
  };
}

function Mark({
  agentIndex,
  you,
  busy,
  color,
  avatar,
}: {
  agentIndex: number;
  you?: boolean;
  busy?: boolean;
  color?: string;
  avatar?: ReactNode;
}) {
  if (avatar) {
    return (
      <span className="ui-crsc__logo" data-busy={busy ? "" : undefined} aria-hidden="true">
        {avatar}
      </span>
    );
  }
  const bits = you ? ALL_PIXELS : (PIXEL_MASKS[agentIndex % PIXEL_MASKS.length] ?? PIXEL_MASKS[0]!);
  return (
    <span
      className="ui-crsc__mark"
      data-you={you ? "" : undefined}
      data-busy={busy ? "" : undefined}
      aria-hidden="true"
      style={color ? withVars({ "--ui-crsc-c": color }) : undefined}
    >
      {PIXEL_CELLS.map((pixel) => (
        <i
          key={pixel.key}
          data-on={bits & pixel.bit ? "" : undefined}
          style={{ animationDelay: `${pixel.delay}ms` }}
        />
      ))}
    </span>
  );
}

function ToolIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path
        d="M3.8 3.6 1.6 6l2.2 2.4M8.2 3.6 10.4 6 8.2 8.4"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M6.9 2.8 5.1 9.2"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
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
        strokeWidth="1"
        strokeLinecap="round"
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
      <path d="M1.6 5.1h8.8" stroke="currentColor" strokeWidth="1" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M4.6 4.6 11.4 11.4M11.4 4.6 4.6 11.4"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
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
  );
}

function LinkIcon() {
  return (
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
  );
}

function AttachmentIcon({ attachment }: { attachment: StreamAttachment }) {
  if (attachment.kind?.toLowerCase() === "link") return <LinkIcon />;
  const kind = attachmentKind(attachment);
  if (kind === "table") return <TableIcon />;
  if (kind === "folder") return <FolderIcon />;
  if (kind === "doc") return <DocIcon />;
  return <ToolIcon />;
}

function PreviewContent({ attachment }: { attachment: StreamAttachment }) {
  const kind = attachmentKind(attachment);
  const text = attachment.preview?.trim();
  if (!text) {
    return <p className="ui-crsc__window-empty">{`No preview for ${attachment.label}`}</p>;
  }
  if (kind === "table") {
    const [head, ...rows] = text.split(/\r?\n/).map((line) => line.split(","));
    return (
      <table className="ui-crsc__sheet">
        {head ? (
          <thead>
            <tr>
              {keyed(head, (cell) => cell).map((cell) => (
                <th key={cell.key}>{cell.value}</th>
              ))}
            </tr>
          </thead>
        ) : null}
        <tbody>
          {keyed(rows, (row) => row.join(",")).map((row) => (
            <tr key={row.key}>
              {keyed(row.value, (cell) => cell).map((cell) => (
                <td key={cell.key}>{cell.value}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    );
  }
  if (kind === "folder") {
    return (
      <ul className="ui-crsc__tree">
        {keyed(text.split(/\r?\n/), (line) => line).map((line) => (
          <li key={line.key}>
            {line.value.endsWith("/") ? <FolderIcon /> : <DocIcon />}
            {line.value}
          </li>
        ))}
      </ul>
    );
  }
  if (/\.md$/i.test(attachment.label)) {
    const rows = text
      .split(/\r?\n/)
      .filter((line, index, all) => line || !(all[index - 1] ?? "").startsWith("#"));
    return (
      <div className="ui-crsc__doc">
        {keyed(rows, (line) => line).map((row) => {
          const heading = /^#{1,3}\s+(.*)$/.exec(row.value);
          return heading ? (
            <p key={row.key} className="ui-crsc__doc-h">
              {heading[1]}
            </p>
          ) : (
            <p key={row.key}>{row.value || "\u00A0"}</p>
          );
        })}
      </div>
    );
  }
  return (
    <pre
      className="ui-crsc__doc"
      data-code={CODE_LABEL.test(attachment.label) || attachment.kind === "tool" ? "" : undefined}
    >
      {text}
    </pre>
  );
}

function renderWithLogos(text: string, logos?: Record<string, ReactNode>): ReactNode {
  const names = logos ? Object.keys(logos).filter(Boolean) : [];
  if (names.length === 0) return text;
  const sorted = [...names].toSorted((left, right) => right.length - left.length);
  const pattern = new RegExp(`(${sorted.map(escapeRegExp).join("|")})`, "g");
  return keyed(text.split(pattern), (part) => part).map((entry) => {
    const logo = logos?.[entry.value];
    if (!logo) return entry.value;
    return (
      <span key={entry.key} className="ui-crsc__co">
        <span className="ui-crsc__co-logo" aria-hidden="true">
          {logo}
        </span>
        {entry.value}
      </span>
    );
  });
}

/* oxlint-disable jsx-a11y/no-noninteractive-element-to-interactive-role -- the agent menu is a listbox of options */
export function CollaborationStream({
  agents,
  messages,
  task,
  live = false,
  selected,
  onSelectedChange,
  focusAgent,
  onFocusAgentChange,
  onSend,
  placeholder = DEFAULT_PLACEHOLDER,
  logos,
  maxHeight = 520,
  title = "Agent chat",
  className,
}: CollaborationStreamProps) {
  const [picked, setPicked] = useChange<string | null>(selected, null, onSelectedChange);
  const [activeAgent, setActiveAgent] = useChange<string | null>(
    focusAgent,
    null,
    onFocusAgentChange,
  );

  const [text, setText] = useState("");
  const [reply, setReply] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuQuery, setMenuQuery] = useState("");
  const [activeOption, setActiveOption] = useState(0);
  const [preview, setPreview] = useState<{ messageId: string; index: number } | null>(null);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(() => new Set());
  const [flash, setFlash] = useState<string | null>(null);
  const [more, setMore] = useState<"" | "start" | "end" | "both">("");
  const [newCount, setNewCount] = useState(0);
  const bottomRef = useRef(true);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [tabFocus, setTabFocus] = useState<string | null>(null);

  const menuId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const tabsRef = useRef<HTMLDivElement | null>(null);
  const streamRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const fieldRef = useRef<HTMLTextAreaElement | null>(null);
  const windowRef = useRef<HTMLDivElement | null>(null);
  const previewTriggerRef = useRef<HTMLElement | null>(null);
  const itemRefs = useRef(new Map<string, HTMLElement>());
  const seenRef = useRef<Set<string> | null>(null);
  const previousLengthRef = useRef(messages.length);
  const timers = useRef<number[]>([]);

  const later = useCallback((run: () => void, ms: number) => {
    // react-doctor-disable-next-line effect-needs-cleanup -- every handle is tracked and cleared on unmount.
    const id = window.setTimeout(() => {
      timers.current = timers.current.filter((timer) => timer !== id);
      run();
    }, ms);
    timers.current.push(id);
  }, []);

  useEffect(
    () => () => {
      for (const timer of timers.current) window.clearTimeout(timer);
      timers.current = [];
    },
    [],
  );

  const agentIndex = useCallback(
    (id: string) => {
      const index = agents.findIndex((agent) => agent.id === id);
      return index === -1 ? 0 : index;
    },
    [agents],
  );

  const agentOf = useCallback((id: string) => agents.find((agent) => agent.id === id), [agents]);

  const nameOf = useCallback(
    (id: string) => {
      if (id === "you") return "You";
      if (id === "all") return "everyone";
      return agentOf(id)?.name ?? id;
    },
    [agentOf],
  );

  const showComposer = Boolean(onSend);

  const shown = useMemo(
    () =>
      activeAgent === null
        ? messages
        : messages.filter(
            (message) => message.from === activeAgent || toList(message.to).includes(activeAgent),
          ),
    [messages, activeAgent],
  );

  const tabs = useMemo(() => {
    const present: string[] = [];
    for (const message of messages) {
      if (message.kind === "spawn" || present.includes(message.from)) continue;
      if (message.from === "you" || agents.some((entry) => entry.id === message.from)) {
        present.push(message.from);
      }
    }
    return [
      { id: null as string | null, label: "Everyone", agent: undefined as StreamAgent | undefined },
      ...present.map((id) => ({
        id: id as string | null,
        label: id === "you" ? "You" : (agents.find((entry) => entry.id === id)?.name ?? id),
        agent: agents.find((entry) => entry.id === id),
      })),
    ];
  }, [agents, messages]);

  const selectedId =
    picked !== null && messages.some((message) => message.id === picked) ? picked : null;
  const keeps = selectedId !== null || activeAgent !== null;
  const keepsMessage = (message: StreamMessage): boolean => {
    if (selectedId !== null) return message.id === selectedId;
    if (activeAgent === null) return true;
    return (
      message.from === activeAgent ||
      toList(message.to).includes(activeAgent) ||
      (toList(message.to).includes("all") && message.from !== activeAgent)
    );
  };

  const answered = useMemo(
    () =>
      new Set(
        messages
          .filter(
            (message): message is StreamMessage & { replyTo: string } =>
              message.from === "you" && Boolean(message.replyTo),
          )
          .map((message) => message.replyTo),
      ),
    [messages],
  );

  const rovingId =
    focusedId !== null && messages.some((message) => message.id === focusedId)
      ? focusedId
      : (shown[shown.length - 1]?.id ?? null);

  const previewMessage = preview
    ? messages.find((message) => message.id === preview.messageId)
    : undefined;
  const previewAttachment =
    preview && previewMessage ? previewMessage.attachments?.[preview.index] : undefined;
  const replyMessage = reply ? messages.find((message) => message.id === reply) : undefined;

  const named = useMemo(() => {
    const ids = new Set<string>();
    if (replyMessage) ids.add(replyMessage.from);
    for (const agent of [...agents]
      .toSorted((a, b) => b.name.length - a.name.length)
      .filter((entry) => text.toLowerCase().includes(`@${entry.name.toLowerCase()}`))) {
      ids.add(agent.id);
    }
    ids.delete("you");
    return [...ids];
  }, [agents, text, replyMessage]);

  const options = useMemo(() => {
    const query = menuQuery.trim().toLowerCase();
    if (!query) return agents.slice(0, 6);
    return agents.filter((agent) => agent.name.toLowerCase().includes(query)).slice(0, 6);
  }, [agents, menuQuery]);

  const measuredOption = Math.min(Math.max(activeOption, 0), Math.max(options.length - 1, 0));
  const menuShown = menuOpen && options.length > 0;

  const pick = useCallback(
    (id: string | null) => {
      if (id !== null) {
        setFocusedId(id);
        setActiveAgent(null);
      }
      setPicked(picked === id ? null : id);
    },
    [picked, setPicked, setActiveAgent],
  );

  const startReply = (id: string) => {
    setReply(id);
    setPicked(null);
    requestAnimationFrame(() => fieldRef.current?.focus());
  };

  const jumpTo = (id: string) => {
    const element = itemRefs.current.get(id);
    element?.scrollIntoView({ block: "nearest", behavior: calmMotion() ? "auto" : "smooth" });
    setFocusedId(id);
    setFlash(id);
    later(() => setFlash((current) => (current === id ? null : current)), FLASH_MS);
  };

  const openPreview = (messageId: string, index: number, trigger: HTMLElement) => {
    previewTriggerRef.current = trigger;
    setPreview({ messageId, index });
  };

  const closePreview = useCallback(() => setPreview(null), []);

  const showLatest = () => {
    const element = scrollRef.current;
    if (!element) return;
    element.scrollTo({
      top: element.scrollHeight,
      behavior: calmMotion() ? "auto" : "smooth",
    });
    setNewCount(0);
  };

  const onScroll = () => {
    const element = scrollRef.current;
    if (!element) return;
    const bottom = element.scrollHeight - element.scrollTop - element.clientHeight < 24;
    bottomRef.current = bottom;
    if (bottom) setNewCount(0);
  };

  useEffect(() => {
    const ids = messages.map((message) => message.id);
    if (seenRef.current === null) {
      seenRef.current = new Set(ids);
      return;
    }
    const added = ids.filter((id) => !seenRef.current?.has(id));
    for (const id of ids) seenRef.current.add(id);
    if (added.length === 0) return;
    setFresh(new Set(added));
    later(() => setFresh(new Set()), FRESH_MS);
  }, [messages, later]);

  const lastTyping = messages[messages.length - 1]?.typing;

  useLayoutEffect(() => {
    const element = scrollRef.current;
    const added = messages.length - previousLengthRef.current;
    previousLengthRef.current = messages.length;
    if (!element) return;
    if (bottomRef.current) {
      element.scrollTo({
        top: element.scrollHeight,
        behavior: calmMotion() || added <= 0 ? "auto" : "smooth",
      });
    } else if (added > 0) {
      setNewCount((count) => count + added);
    }
  }, [messages.length]);

  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (element && lastTyping !== undefined && bottomRef.current) {
      element.scrollTop = element.scrollHeight;
    }
  }, [lastTyping]);

  const measureTabs = useCallback(() => {
    const element = tabsRef.current;
    if (!element) return;
    const start = element.scrollLeft > 2;
    const end = element.scrollLeft + element.clientWidth < element.scrollWidth - 2;
    setMore(start && end ? "both" : start ? "start" : end ? "end" : "");
  }, []);

  useLayoutEffect(() => {
    measureTabs();
    const element = tabsRef.current;
    if (!element) return;
    const observer = new ResizeObserver(measureTabs);
    observer.observe(element);
    element.addEventListener("scroll", measureTabs, { passive: true });
    return () => {
      observer.disconnect();
      element.removeEventListener("scroll", measureTabs);
    };
  }, [measureTabs]);

  useEffect(() => {
    if (!preview) return;
    const element = windowRef.current;
    const trigger = previewTriggerRef.current;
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
    return () => {
      document.removeEventListener("keydown", onKey, true);
      trigger?.focus();
    };
  }, [preview, closePreview, previewTriggerRef]);

  /* oxlint-disable-next-line react/exhaustive-effect-dependencies -- the guard state and setters are listed; the rest are stable refs */
  useEffect(() => {
    if (!keeps) return;
    const onPointerDown = (event: globalThis.PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (windowRef.current?.contains(target)) return;
      if (selectedId !== null && !itemRefs.current.get(selectedId)?.contains(target)) {
        setPicked(null);
      }
      if (rootRef.current && !rootRef.current.contains(target)) setActiveAgent(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [keeps, selectedId, setPicked, setActiveAgent, itemRefs, rootRef]);

  const onTabsKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const buttons = Array.from(
      tabsRef.current?.querySelectorAll<HTMLButtonElement>(".ui-crsc__tab") ?? [],
    );
    const active = document.activeElement;
    const current = buttons.findIndex((button) => button === active);
    if (current === -1) return;
    const rtl = tabsRef.current ? getComputedStyle(tabsRef.current).direction === "rtl" : false;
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

  const onStreamKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(
      streamRef.current?.querySelectorAll<HTMLElement>(".ui-crsc__msg, .ui-crsc__system") ?? [],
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

  const onRootKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Escape") return;
    if (preview) return;
    if (menuOpen) return;
    if (reply) {
      setReply(null);
      return;
    }
    if (picked !== null) {
      setPicked(null);
      return;
    }
    if (activeAgent !== null) setActiveAgent(null);
  };

  const openMenu = (query = "") => {
    setMenuQuery(query);
    setActiveOption(0);
    setMenuOpen(true);
  };

  const choose = (agent: StreamAgent) => {
    setMenuOpen(false);
    setMenuQuery("");
    const element = fieldRef.current;
    const caret = element?.selectionStart ?? text.length;
    const before = text.slice(0, caret);
    const after = text.slice(caret);
    const token = /@[^\s@]*$/.exec(before);
    const prefix = token
      ? before.replace(/@[^\s@]*$/, `@${agent.name} `)
      : `${before}${before && !/\s$/.test(before) ? " " : ""}@${agent.name} `;
    setText(prefix + after);
    requestAnimationFrame(() => {
      element?.focus();
      element?.setSelectionRange(prefix.length, prefix.length);
    });
  };

  const onFieldChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    const next = event.target.value;
    setText(next);
    const caret = event.target.selectionStart ?? next.length;
    if (/(^|\s)@[^\s@]*$/.test(next.slice(0, caret)))
      openMenu(/(^|\s)@([^\s@]*)$/.exec(next.slice(0, caret))?.[2] ?? "");
    else if (menuOpen) setMenuOpen(false);
  };

  const send = () => {
    const body = text.trim();
    if (!body || !onSend) return;
    onSend({
      text: body,
      to: named.length > 0 ? named : ["all"],
      ...(reply ? { replyTo: reply } : {}),
    });
    setText("");
    setReply(null);
    setMenuOpen(false);
  };

  const onFieldKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (menuShown) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : -1;
        const length = Math.max(options.length, 1);
        setActiveOption((measuredOption + step + length) % length);
        return;
      }
      if (event.key === "Home" || event.key === "End") {
        event.preventDefault();
        setActiveOption(event.key === "Home" ? 0 : Math.max(options.length - 1, 0));
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        const option = options[measuredOption];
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
    if (event.key === "Escape" && reply) {
      event.preventDefault();
      event.stopPropagation();
      setReply(null);
    }
  };

  const toolbarLabel = `${title}${task ? `: ${task}` : ""} – show messages of`;
  const scrollStyle: CSSProperties = showComposer ? { height: maxHeight } : { maxHeight };

  return (
    <div
      ref={rootRef}
      className={cn("ui-crsc", className)}
      data-picking={keeps ? "" : undefined}
      onKeyDown={onRootKeyDown}
    >
      <div className="ui-crsc__top">
        <div
          ref={tabsRef}
          className="ui-crsc__tabs"
          role="toolbar"
          tabIndex={-1}
          aria-label={toolbarLabel}
          data-more={more || undefined}
          onKeyDown={onTabsKeyDown}
        >
          {tabs.map((tab) => {
            const pressed = activeAgent === tab.id;
            return (
              <Button
                unstyled
                key={tab.id ?? "everyone"}
                type="button"
                className="ui-crsc__tab"
                aria-pressed={pressed}
                tabIndex={tabFocus === tab.id ? 0 : -1}
                title={
                  tab.agent
                    ? [tab.agent.name, tab.agent.model].filter(Boolean).join(" · ")
                    : tab.id === "you"
                      ? "You"
                      : undefined
                }
                onFocus={() => setTabFocus(tab.id)}
                onClick={() => {
                  setPicked(null);
                  setActiveAgent(tab.id === null ? null : activeAgent === tab.id ? null : tab.id);
                }}
              >
                {tab.id !== null ? (
                  <Mark
                    agentIndex={tab.agent ? agentIndex(tab.agent.id) : 0}
                    you={tab.id === "you"}
                    color={
                      tab.agent ? PALETTE[agentIndex(tab.agent.id) % PALETTE.length] : undefined
                    }
                    avatar={tab.agent?.avatar}
                  />
                ) : null}
                {tab.id === null ? (
                  tab.label
                ) : (
                  <span className="ui-crsc__tab-name" dir="auto">
                    {tab.label}
                  </span>
                )}
              </Button>
            );
          })}
        </div>
        {live ? (
          <span className="ui-crsc__live">
            <span className="ui-crsc__pulse" aria-hidden="true" />
            Live
          </span>
        ) : null}
      </div>

      <div className="ui-crsc__panel">
        <div ref={scrollRef} className="ui-crsc__scroll" style={scrollStyle} onScroll={onScroll}>
          {messages.length === 0 ? (
            <p className="ui-crsc__empty">
              {live ? "Waiting for the first message…" : "No messages in this run"}
            </p>
          ) : (
            <div
              ref={streamRef}
              className="ui-crsc__stream"
              role="log"
              aria-label={title}
              aria-live={live ? "polite" : undefined}
              onKeyDown={onStreamKeyDown}
            >
              {shown.map((message, index) => {
                const previous = shown[index - 1];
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
                const isPicked = picked === message.id;
                const attention =
                  message.kind === "question" &&
                  !message.typing &&
                  recipients.includes("you") &&
                  !answered.has(message.id);
                const isRetained = keeps && keepsMessage(message);
                const isFresh = fresh.has(message.id);
                const isFlash = flash === message.id;
                const at = stampOf(message.at);

                if (message.kind === "spawn" && recipients.length === 1) {
                  return (
                    <div
                      key={message.id}
                      ref={(element) => {
                        if (element) itemRefs.current.set(message.id, element);
                        else itemRefs.current.delete(message.id);
                      }}
                      tabIndex={rovingId === message.id ? 0 : -1}
                      className="ui-crsc__system"
                      data-stream-id={message.id}
                      data-same={same ? "" : undefined}
                      data-fresh={isFresh ? "" : undefined}
                      data-kept={isRetained ? "" : undefined}
                      aria-label={`${fromName} started ${recipientNames}: ${message.text}`}
                      onFocus={(event) => {
                        if (event.target === event.currentTarget) setFocusedId(message.id);
                      }}
                      onClick={() => pick(message.id)}
                      onKeyDown={onActivate(() => pick(message.id))}
                    >
                      <span className="ui-crsc__system-text" dir="auto" title={message.text}>
                        {`${fromName} started`}
                        <span className="ui-crsc__system-name">{recipientNames}</span>
                      </span>
                    </div>
                  );
                }

                const quoted = message.replyTo
                  ? messages.find((entry) => entry.id === message.replyTo)
                  : undefined;
                const quoteAbove = quoted !== undefined && previous?.id === quoted.id;
                const showQuote = quoted !== undefined && !quoteAbove;
                const plainQuote = quoted === undefined && !same;
                const quotePrefix = quoted !== undefined && recipients.includes(quoted.from);

                return (
                  <div
                    key={message.id}
                    ref={(element) => {
                      if (element) itemRefs.current.set(message.id, element);
                      else itemRefs.current.delete(message.id);
                    }}
                    tabIndex={rovingId === message.id ? 0 : -1}
                    className="ui-crsc__msg"
                    data-stream-id={message.id}
                    data-you={message.from === "you" ? "" : undefined}
                    data-typing={message.typing ? "" : undefined}
                    data-selected={isPicked ? "" : undefined}
                    aria-current={isPicked ? "true" : undefined}
                    data-same={same ? "" : undefined}
                    data-fresh={isFresh ? "" : undefined}
                    data-kept={isRetained ? "" : undefined}
                    data-flash={isFlash ? "" : undefined}
                    aria-label={
                      message.typing
                        ? `${fromName} to ${recipientNames}${at ? `, ${at}` : ""}: writing…`
                        : `${fromName} to ${recipientNames}${at ? `, ${at}` : ""}: ${message.text}`
                    }
                    onFocus={(event) => {
                      if (event.target === event.currentTarget) setFocusedId(message.id);
                    }}
                    onClick={() => {
                      const opening = picked !== message.id;
                      pick(message.id);
                      if (opening && message.details) {
                        later(() => {
                          itemRefs.current
                            .get(message.id)
                            ?.querySelector(".ui-crsc__more")
                            ?.scrollIntoView({
                              block: "nearest",
                              behavior: calmMotion() ? "auto" : "smooth",
                            });
                        }, 340);
                      }
                    }}
                    onKeyDown={onActivate(() => pick(message.id))}
                  >
                    {!same ? (
                      <span className="ui-crsc__side">
                        <Mark
                          agentIndex={agentIndex(message.from)}
                          you={message.from === "you"}
                          busy={message.typing}
                          color={
                            message.from === "you"
                              ? undefined
                              : PALETTE[agentIndex(message.from) % PALETTE.length]
                          }
                          avatar={agentOf(message.from)?.avatar}
                        />
                      </span>
                    ) : null}
                    <div className="ui-crsc__body">
                      {!same ? (
                        <div className="ui-crsc__head">
                          <span className="ui-crsc__from" dir="auto">
                            {fromName}
                          </span>
                          {message.kind === "handoff" ? (
                            <span className="ui-crsc__tag">Handoff</span>
                          ) : null}
                          {attention ? <span className="ui-crsc__needs">Needs you</span> : null}
                          {attention && showComposer ? (
                            <Button
                              unstyled
                              type="button"
                              className="ui-crsc__reply"
                              tabIndex={rovingId === message.id ? 0 : -1}
                              aria-label={`Reply to ${fromName}`}
                              onPointerDown={(event) => event.stopPropagation()}
                              onClick={(event) => {
                                event.stopPropagation();
                                startReply(message.id);
                              }}
                            >
                              Reply
                            </Button>
                          ) : null}
                          {at && !message.typing ? <span className="ui-crsc__at">{at}</span> : null}
                        </div>
                      ) : null}

                      {showQuote && quoted ? (
                        <Button
                          unstyled
                          type="button"
                          className="ui-crsc__quote"
                          tabIndex={-1}
                          aria-label={`Replying to ${nameOf(quoted.from)}: ${quoted.text} – show it`}
                          onClick={(event) => {
                            event.stopPropagation();
                            jumpTo(quoted.id);
                          }}
                        >
                          <span className="ui-crsc__quote-name" dir="auto">
                            {quotePrefix ? <span className="ui-crsc__quote-to">to</span> : null}
                            <Mark
                              agentIndex={agentIndex(quoted.from)}
                              you={quoted.from === "you"}
                              color={
                                quoted.from === "you"
                                  ? undefined
                                  : PALETTE[agentIndex(quoted.from) % PALETTE.length]
                              }
                              avatar={agentOf(quoted.from)?.avatar}
                            />
                            {nameOf(quoted.from)}
                          </span>
                          <span className="ui-crsc__quote-text" dir="auto">
                            {quoted.text}
                          </span>
                        </Button>
                      ) : plainQuote ? (
                        <span className="ui-crsc__quote" data-only="">
                          <span className="ui-crsc__quote-name" dir="auto">
                            <span className="ui-crsc__quote-to">to</span>
                            {recipients.includes("all")
                              ? "Everyone"
                              : recipients
                                  .slice(0, recipients.length > RECIPIENT_CAP ? 2 : RECIPIENT_CAP)
                                  .map((id) => (
                                    <span key={id} className="ui-crsc__quote-who">
                                      <Mark
                                        agentIndex={agentIndex(id)}
                                        you={id === "you"}
                                        color={
                                          id === "you"
                                            ? undefined
                                            : PALETTE[agentIndex(id) % PALETTE.length]
                                        }
                                        avatar={agentOf(id)?.avatar}
                                      />
                                      {nameOf(id)}
                                    </span>
                                  ))}
                            {recipients.length > RECIPIENT_CAP && !recipients.includes("all") ? (
                              <span
                                className="ui-crsc__quote-more"
                                title={recipients.map(nameOf).join(", ")}
                              >
                                {`+${recipients.length - 2}`}
                              </span>
                            ) : null}
                          </span>
                        </span>
                      ) : null}

                      {message.typing ? (
                        <span className="ui-crsc__shimmer" data-text="Writing…">
                          Writing…
                        </span>
                      ) : (
                        <p className="ui-crsc__text" dir="auto">
                          {renderWithLogos(message.text, logos)}
                        </p>
                      )}

                      {!message.typing && message.attachments?.length ? (
                        <div className="ui-crsc__files" dir="auto">
                          {keyed(message.attachments, (attachment) => attachment.label).map(
                            ({ key, value: attachment }, slot) => (
                              <Button
                                unstyled
                                key={key}
                                type="button"
                                className="ui-crsc__file"
                                title={attachment.label}
                                aria-label={`Open ${attachment.label}`}
                                aria-haspopup="dialog"
                                tabIndex={rovingId === message.id ? 0 : -1}
                                onKeyDown={(event) => event.stopPropagation()}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  openPreview(message.id, slot, event.currentTarget);
                                }}
                              >
                                <AttachmentIcon attachment={attachment} />
                                <span className="ui-crsc__file-name" dir="auto">
                                  {attachment.kind === "link" || attachment.kind === "tool"
                                    ? attachment.label
                                    : shortLabel(attachment.label)}
                                </span>
                              </Button>
                            ),
                          )}
                        </div>
                      ) : null}
                    </div>

                    {message.details ? (
                      <div
                        className="ui-crsc__more"
                        inert={!isPicked}
                        data-open={isPicked ? "" : undefined}
                      >
                        <div
                          className="ui-crsc__card"
                          onClick={(event) => event.stopPropagation()}
                          onKeyDown={(event) => event.stopPropagation()}
                        >
                          {message.details.facts?.length ? (
                            <dl className="ui-crsc__facts">
                              {message.details.facts.map((fact) => (
                                <div key={fact.label}>
                                  <dt>{fact.label}</dt>
                                  <dd>{fact.value}</dd>
                                </div>
                              ))}
                            </dl>
                          ) : null}
                          {message.details.items?.length ? (
                            <ul className="ui-crsc__items">
                              {keyed(message.details.items, (entry) =>
                                typeof entry === "string" ? entry : entry.label,
                              ).map((raw) => {
                                const item: StreamDetailItem =
                                  typeof raw.value === "string" ? { label: raw.value } : raw.value;
                                return (
                                  <li key={raw.key} className="ui-crsc__item">
                                    <span className="ui-crsc__tile" aria-hidden="true">
                                      {item.icon ?? <span className="ui-crsc__tile-dot" />}
                                    </span>
                                    <span
                                      className="ui-crsc__item-label"
                                      dir="auto"
                                      title={item.label}
                                    >
                                      {item.label}
                                    </span>
                                    {item.detail ? (
                                      <span
                                        className="ui-crsc__item-detail"
                                        dir="auto"
                                        title={item.detail}
                                      >
                                        {item.detail}
                                      </span>
                                    ) : null}
                                  </li>
                                );
                              })}
                            </ul>
                          ) : null}
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {newCount > 0 ? (
          <Button unstyled type="button" className="ui-crsc__new" onClick={showLatest}>
            {`${newCount} new ↓`}
          </Button>
        ) : null}

        {preview && previewMessage && previewAttachment ? (
          <div
            className="ui-crsc__preview"
            onPointerDown={(event) => {
              if (event.target === event.currentTarget) closePreview();
            }}
          >
            <div
              ref={windowRef}
              className="ui-crsc__window"
              role="dialog"
              aria-modal="true"
              aria-label={previewAttachment.label}
            >
              <div className="ui-crsc__window-head">
                <span className="ui-crsc__window-icon">
                  <AttachmentIcon attachment={previewAttachment} />
                </span>
                <span className="ui-crsc__window-title">
                  <span className="ui-crsc__window-name">{previewAttachment.label}</span>
                  <span className="ui-crsc__window-meta">
                    <Mark
                      agentIndex={agentIndex(previewMessage.from)}
                      you={previewMessage.from === "you"}
                      color={
                        previewMessage.from === "you"
                          ? undefined
                          : PALETTE[agentIndex(previewMessage.from) % PALETTE.length]
                      }
                      avatar={agentOf(previewMessage.from)?.avatar}
                    />
                    {`${nameOf(previewMessage.from)}${stampOf(previewMessage.at) ? ` · ${stampOf(previewMessage.at)}` : ""}${previewAttachment.meta ? ` · ${previewAttachment.meta}` : ""}`}
                  </span>
                </span>
                <Button
                  unstyled
                  type="button"
                  className="ui-crsc__preview-close"
                  aria-label="Close preview"
                  onClick={closePreview}
                >
                  <CloseIcon />
                </Button>
              </div>
              <div className="ui-crsc__window-body" tabIndex={0}>
                <PreviewContent attachment={previewAttachment} />
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {showComposer ? (
        <div className="ui-crsc__composer">
          {menuShown ? (
            <ul className="ui-crsc__menu" role="listbox" id={menuId} aria-label="Agents">
              {options.map((agent, index) => (
                <li
                  key={agent.id}
                  className="ui-crsc__option"
                  role="option"
                  aria-selected={index === measuredOption}
                  onPointerDown={(event) => {
                    event.preventDefault();
                    choose(agent);
                  }}
                  onPointerEnter={() => setActiveOption(index)}
                >
                  <Mark
                    agentIndex={agentIndex(agent.id)}
                    color={PALETTE[agentIndex(agent.id) % PALETTE.length]}
                    avatar={agent.avatar}
                  />
                  <span dir="auto">{agent.name}</span>
                  {agent.model ? (
                    <span className="ui-crsc__option-model">{agent.model}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
          {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events -- the write area only forwards clicks to the composer textarea, which is the keyboard target */}
          <div className="ui-crsc__write" onClick={() => fieldRef.current?.focus()}>
            {replyMessage ? (
              <div className="ui-crsc__quote ui-crsc__quote--draft">
                <span className="ui-crsc__quote-name" dir="auto">
                  <span className="ui-crsc__quote-to">to</span>
                  <Mark
                    agentIndex={agentIndex(replyMessage.from)}
                    you={replyMessage.from === "you"}
                    color={
                      replyMessage.from === "you"
                        ? undefined
                        : PALETTE[agentIndex(replyMessage.from) % PALETTE.length]
                    }
                    avatar={agentOf(replyMessage.from)?.avatar}
                  />
                  {nameOf(replyMessage.from)}
                  <Button
                    unstyled
                    type="button"
                    className="ui-crsc__unreply"
                    aria-label="Don't reply to this message"
                    onClick={(event) => {
                      event.stopPropagation();
                      setReply(null);
                    }}
                  >
                    ×
                  </Button>
                </span>
                <span className="ui-crsc__quote-text" dir="auto">
                  {replyMessage.text}
                </span>
              </div>
            ) : null}
            <Textarea
              unstyled
              ref={fieldRef}
              className="ui-crsc__field"
              rows={1}
              role="combobox"
              value={text}
              placeholder={replyMessage ? `Answer ${nameOf(replyMessage.from)}…` : placeholder}
              aria-label="Message the agents"
              aria-autocomplete="list"
              aria-expanded={menuShown}
              aria-controls={menuId}
              onChange={onFieldChange}
              onBlur={() => setMenuOpen(false)}
              onKeyDown={onFieldKeyDown}
            />
            <div className="ui-crsc__tools">
              <Button
                unstyled
                type="button"
                className="ui-crsc__at-btn"
                aria-label="Name an agent"
                aria-expanded={menuShown}
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => {
                  fieldRef.current?.focus();
                  setMenuQuery("");
                  setActiveOption(0);
                  setMenuOpen(!menuOpen);
                }}
              >
                @
              </Button>
              <span className="ui-crsc__for">
                {named.length === 0 ? (
                  "to everyone"
                ) : (
                  <>
                    to{" "}
                    {named.slice(0, named.length > RECIPIENT_CAP ? 2 : RECIPIENT_CAP).map((id) => (
                      <span key={id} className="ui-crsc__for-who">
                        <Mark
                          agentIndex={agentIndex(id)}
                          color={PALETTE[agentIndex(id) % PALETTE.length]}
                          avatar={agentOf(id)?.avatar}
                        />
                        {nameOf(id)}
                      </span>
                    ))}
                    {named.length > RECIPIENT_CAP ? (
                      <span className="ui-crsc__for-more" title={named.map(nameOf).join(", ")}>
                        {`+${named.length - 2}`}
                      </span>
                    ) : null}
                  </>
                )}
              </span>
              <Button
                unstyled
                type="button"
                className="ui-crsc__send"
                aria-label="Send"
                disabled={!text.trim()}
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
