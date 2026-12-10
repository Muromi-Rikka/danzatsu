"use client";

/* oxlint-disable react/refs react/purity react/exhaustive-effect-dependencies react-hooks/exhaustive-deps react/set-state-in-effect react/immutability react/no-object-type-as-default-prop react/no-array-index-key oxc/no-map-spread jsx-a11y/click-events-have-key-events jsx-a11y/interactive-supports-focus jsx-a11y/control-has-associated-label unicorn/prefer-add-event-listener unicorn/no-useless-spread unicorn/no-array-sort eslint/no-extra-boolean-cast eslint/no-unused-expressions typescript/no-unnecessary-type-assertion typescript/no-unnecessary-type-conversion typescript/no-unsafe-type-assertion */

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/chat-composer/chat-composer.css";
import {
  AddIcon,
  ApproveIcon,
  AttachIcon,
  CheckIcon,
  Chevron,
  ClaudeLogo,
  ClickUpLogo,
  DeepSeekLogo,
  DiscardIcon,
  DocIcon,
  DrawIcon,
  FolderIcon,
  FolderMark,
  GmailLogo,
  GlmLogo,
  GoalIcon,
  HandsIcon,
  KimiLogo,
  LlamaLogo,
  MicIcon,
  MistralLogo,
  OpenAILogo,
  PlanIcon,
  QwenLogo,
  SendIcon,
  ShieldIcon,
  SkillIcon,
  SlackLogo,
  SparkleIcon,
  STROKE,
} from "./icons";
import { Button } from "@danzatsu/agent-ui/button";
import { Textarea } from "@danzatsu/agent-ui/textarea";

export interface ComposerModel {
  id: string;
  name: string;
  description?: string;
  Logo?: () => ReactNode;
}

export interface ComposerApp {
  id: string;
  name: string;
  Logo?: () => ReactNode;
}

export interface ComposerApproval {
  id: string;
  label: string;
  description: string;
  Icon: () => ReactNode;
  tone?: string;
}

export interface ChatComposerProps {
  placeholder?: string;
  models?: ComposerModel[];
  /** The sentence the simulated dictation writes */
  dictation?: string;
  onSend?: (text: string, meta: { model: string }) => void;
  onModelChange?: (model: ComposerModel) => void;
  onAttach?: (id: string) => void;
  /** Approval mode the composer starts in */
  approval?: string;
  onApprovalChange?: (id: string) => void;
  onLearnMore?: () => void;
  folders?: string[];
  folder?: string | null;
  onFolderChange?: (folder: string) => void;
  apps?: ComposerApp[];
  connectedApps?: string[];
  onAppsChange?: (ids: string[]) => void;
  /** A custom footer row replaces the folder and app rows */
  foot?: ReactNode;
  tray?: boolean;
  className?: string;
}

interface MenuRow {
  id: string;
  label: string;
  description?: string;
  icon?: ReactNode;
  checked?: boolean;
  tone?: string;
}

interface MenuSection {
  title?: string;
  rows: MenuRow[];
}

interface PopoverProps {
  open: boolean;
  role?: string;
  label: string;
  head?: ReactNode;
  sections: MenuSection[];
  anchor: RefObject<HTMLElement | null>;
  container: RefObject<HTMLDivElement | null>;
  align?: "start" | "end";
  width?: number;
  wide?: boolean;
  inline?: boolean;
  onPick: (id: string) => void;
  onClose: (focusAnchor?: boolean) => void;
}

const TRACE_LEVELS = 16;
const MIN_LINES = 2;
const MAX_LINES = 4;
const emptyLevels = (): number[] => Array.from({ length: TRACE_LEVELS }, () => 0);

const DEFAULT_APPROVALS: ComposerApproval[] = [
  {
    id: "ask",
    label: "Request approval",
    description: "Always ask before editing outside files or using the internet",
    Icon: HandsIcon,
  },
  {
    id: "auto",
    label: "Approve for me",
    description: "Only ask for potentially unsafe actions",
    Icon: ApproveIcon,
  },
  {
    id: "full",
    label: "Full access",
    description: "Unrestricted access to the internet and all files on your computer",
    Icon: ShieldIcon,
    tone: "alert",
  },
];

const ADD_SECTIONS: Array<{
  title: string;
  rows: Array<{ id: string; label: string; description?: string; Icon: () => ReactNode }>;
}> = [
  {
    title: "Add",
    rows: [
      { id: "files", label: "Files and folders", Icon: AttachIcon },
      { id: "claude", label: "Attach Claude", Icon: ClaudeLogo },
      {
        id: "folder",
        label: "Work in a folder",
        description: "Choose a folder for this chat",
        Icon: FolderIcon,
      },
      {
        id: "goal",
        label: "Goal",
        description: "Set a goal to keep working toward",
        Icon: GoalIcon,
      },
      { id: "plan", label: "Plan mode", description: "Turn on plan mode", Icon: PlanIcon },
      { id: "skill", label: "Record a skill", Icon: SkillIcon },
      { id: "draw", label: "Draw", description: "Sketch a drawing", Icon: DrawIcon },
    ],
  },
  {
    title: "Plugins",
    rows: [
      {
        id: "documents",
        label: "Documents",
        description: "Create and edit documents",
        Icon: () => DocIcon({ color: "#3e7bfa" }),
      },
      {
        id: "pdf",
        label: "PDF",
        description: "Read, create and verify PDFs",
        Icon: () => DocIcon({ color: "#e5484d" }),
      },
    ],
  },
];

const DEFAULT_FOLDERS = ["Q3 Campaign", "Brand assets", "Hiring", "Research"];

const DEFAULT_APPS: ComposerApp[] = [
  { id: "gmail", name: "Gmail", Logo: GmailLogo },
  { id: "slack", name: "Slack", Logo: SlackLogo },
  { id: "clickup", name: "ClickUp", Logo: ClickUpLogo },
];

const DEFAULT_MODELS: ComposerModel[] = [
  { id: "auto", name: "Auto", Logo: SparkleIcon },
  { id: "claude-fable-5-1", name: "Claude Fable 5.1", Logo: ClaudeLogo },
  { id: "claude-opus-5-5", name: "Claude Opus 5.5", Logo: ClaudeLogo },
  { id: "claude-sonnet-5-5", name: "Claude Sonnet 5.5", Logo: ClaudeLogo },
  { id: "claude-haiku-5-5", name: "Claude Haiku 5.5", Logo: ClaudeLogo },
  { id: "gpt-5", name: "GPT-5", Logo: OpenAILogo },
  { id: "gpt-5-mini", name: "GPT-5 mini", Logo: OpenAILogo },
  { id: "deepseek-v4", name: "DeepSeek V4", Logo: DeepSeekLogo },
  { id: "qwen-4-max", name: "Qwen 4 Max", Logo: QwenLogo },
  { id: "kimi-k3", name: "Kimi K3", Logo: KimiLogo },
  { id: "llama-5-405b", name: "Llama 5 405B", Logo: LlamaLogo },
  { id: "mistral-large-3", name: "Mistral Large 3", Logo: MistralLogo },
  { id: "glm-5", name: "GLM-5", Logo: GlmLogo },
];

/** The clipping rect the popover must stay inside: the nearest scrollable
    ancestor clamped to the viewport, or the viewport itself. */
function clipOf(element: HTMLElement): {
  top: number;
  left: number;
  right: number;
  bottom: number;
} {
  for (
    let node = element.parentElement;
    node && node !== document.body;
    node = node.parentElement
  ) {
    const { overflowX, overflowY } = getComputedStyle(node);
    if (overflowX !== "visible" || overflowY !== "visible") {
      const rect = node.getBoundingClientRect();
      return {
        top: Math.max(rect.top, 0),
        left: Math.max(rect.left, 0),
        right: Math.min(rect.right, window.innerWidth),
        bottom: Math.min(rect.bottom, window.innerHeight),
      };
    }
  }
  return { top: 0, left: 0, right: window.innerWidth, bottom: window.innerHeight };
}

function Popover({
  open,
  role = "listbox",
  label,
  head,
  sections,
  anchor,
  container,
  align = "end",
  width = 260,
  wide = false,
  inline = false,
  onPick,
  onClose,
}: PopoverProps): ReactNode {
  const id = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const rowRefs = useRef<Array<HTMLDivElement | null>>([]);
  const rows = sections.flatMap((section) => section.rows);
  const [active, setActive] = useState(0);
  const [place, setPlace] = useState({
    top: 0,
    left: 0,
    width,
    up: true,
    fromTop: 0,
    fromLeft: 0,
    fromRadius: 0,
  });
  const [glide, setGlide] = useState({ y: 0, h: 0, glide: false });
  const [keyboard, setKeyboard] = useState(false);
  const shown = useRef(false);
  const [visible, setVisible] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [scrollable, setScrollable] = useState(false);
  const more = (): void => {
    const panel = panelRef.current;
    if (panel) setScrollable(panel.scrollTop + panel.clientHeight < panel.scrollHeight - 2);
  };
  const [fresh, setFresh] = useState(true);

  useLayoutEffect(() => {
    if (!open) {
      setVisible(false);
      const timer = window.setTimeout(() => setFresh(true), 320);
      return () => window.clearTimeout(timer);
    }
    if (fresh) {
      setFresh(false);
      return;
    }
    if (!anchor.current || !container.current || !panelRef.current) return;
    const anchorRect = anchor.current.getBoundingClientRect();
    const containerRect = container.current.getBoundingClientRect();
    const clip = clipOf(container.current);
    const scale = containerRect.width / (container.current.offsetWidth || containerRect.width) || 1;
    const ideal = Math.min(
      wide ? container.current.offsetWidth : width,
      (clip.right - clip.left) / scale - 16,
    );
    panelRef.current.style.width = `${ideal}px`;
    panelRef.current.style.maxHeight = "";
    const widthScaled = ideal * scale;
    const heightScaled = panelRef.current.offsetHeight * scale;
    const gap = 8 * scale;
    const extra = wide ? -6 * scale : 0;
    const edge = 8 * scale;
    const base = wide ? containerRect : anchorRect;
    const spaceUp = base.top + extra - (clip.top + edge);
    const spaceDown = clip.bottom - edge - (base.bottom + gap);
    const up = wide
      ? spaceUp >= Math.min(heightScaled, 160 * scale) || spaceUp >= spaceDown
      : spaceUp >= heightScaled || spaceUp >= spaceDown;
    const height = Math.min(heightScaled, Math.max(0, up ? spaceUp : spaceDown));
    const clamp = (value: number, min: number, max: number): number =>
      Math.max(min, Math.min(value, max));
    const top = clamp(
      up ? base.top + extra - height : base.bottom + gap,
      clip.top + edge,
      clip.bottom - edge - height,
    );
    const left = clamp(
      wide
        ? containerRect.left
        : align === "start"
          ? anchorRect.left
          : anchorRect.right - widthScaled,
      clip.left + edge,
      clip.right - edge - height === 0 ? clip.right - edge : clip.right - edge - widthScaled,
    );
    const fromLeft = clamp(anchorRect.left - left, 0, widthScaled - 1) / scale;
    const fromTop = (up ? clamp(height - anchorRect.height, 0, height - 1) : 0) / scale;
    panelRef.current.style.maxHeight = `${height / scale}px`;
    setPlace({
      top: (top - containerRect.top) / scale,
      left: (left - containerRect.left) / scale,
      width: ideal,
      up,
      fromTop,
      fromLeft,
      fromRadius: 6,
    });
    setActive(
      Math.max(
        0,
        rows.findIndex((row) => row.checked),
      ),
    );
    setKeyboard(false);
    setPlacing(true);
  }, [open, fresh]);

  useLayoutEffect(() => {
    if (open && !visible && panelRef.current) {
      getComputedStyle(panelRef.current).clipPath; // forces the style flush the placement math reads below
      setPlacing(false);
      setVisible(true);
    }
  }, [place]);

  useEffect(() => {
    if (!visible) return;
    panelRef.current?.focus({ preventScroll: true });
    if (panelRef.current?.matches(":focus-visible")) setKeyboard(true);
    more();
  }, [visible]);

  useLayoutEffect(() => {
    const row = rowRefs.current[active];
    if (row) setGlide({ y: row.offsetTop, h: row.offsetHeight, glide: shown.current && keyboard });
    const panel = panelRef.current;
    if (row && panel && open) {
      if (row.offsetTop < panel.scrollTop) panel.scrollTop = row.offsetTop - 4;
      else if (row.offsetTop + row.offsetHeight > panel.scrollTop + panel.clientHeight) {
        panel.scrollTop = row.offsetTop + row.offsetHeight - panel.clientHeight + 4;
      }
    }
    shown.current = keyboard;
  }, [active, open, keyboard]);

  useEffect(() => {
    if (!open) return undefined;
    const close = (event: PointerEvent): void => {
      const target = event.target as Node;
      if (!panelRef.current?.contains(target) && !anchor.current?.contains(target)) onClose(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open, onClose, anchor]);

  const panelKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    const onPanel = event.target === panelRef.current;
    const headAction = panelRef.current?.querySelector<HTMLElement>(
      ".ui-ccc__menu-head :is(a, button)",
    );
    if (event.key === "Tab" && headAction && onPanel !== event.shiftKey) {
      event.preventDefault();
      (onPanel ? headAction : panelRef.current)?.focus({ preventScroll: true });
      return;
    }
    if (!onPanel && event.key !== "Tab" && event.key !== "Escape") return;
    const last = rows.length - 1;
    const moves: Record<string, number> = {
      ArrowDown: Math.min(last, active + 1),
      ArrowUp: Math.max(0, active - 1),
      Home: 0,
      End: last,
    };
    if (event.key in moves) {
      event.preventDefault();
      setActive(moves[event.key]!);
      setKeyboard(true);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onPick(rows[active]!.id);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onClose(true);
    } else if (event.key === "Tab") {
      anchor.current?.focus({ preventScroll: true });
      onClose(false);
    }
  };

  let index = -1;
  return (
    <div
      className="ui-ccc__menu"
      data-open={visible}
      data-placing={placing}
      data-up={place.up}
      data-inline={inline || undefined}
      data-above={(wide && place.up) || undefined}
      style={
        {
          display: fresh ? "none" : undefined,
          top: place.top,
          left: place.left,
          width: place.width,
          "--from-top": `${place.fromTop}px`,
          "--from-left": `${place.fromLeft}px`,
          "--from-bottom": place.up ? "0px" : `calc(100% - ${place.fromRadius * 2}px)`,
          "--from-radius": `${place.fromRadius}px`,
        } as React.CSSProperties
      }
      inert={!visible}
    >
      <div
        ref={panelRef}
        className="ui-ccc__menu-panel"
        role={role}
        tabIndex={-1}
        aria-label={label}
        aria-activedescendant={`${id}-${active}`}
        onKeyDown={panelKey}
        onPointerLeave={() => setKeyboard(false)}
        onScroll={more}
        data-more={scrollable || undefined}
      >
        <span
          className="ui-ccc__menu-fill"
          aria-hidden="true"
          data-glide={glide.glide}
          style={{
            transform: `translateY(${glide.y}px)`,
            height: glide.h,
            opacity: Number(!!keyboard),
          }}
        />
        {head ? <div className="ui-ccc__menu-head">{head}</div> : null}
        {sections.map((section, at) => (
          <div className="ui-ccc__menu-section" role="group" aria-label={section.title} key={at}>
            {section.title ? (
              <div className="ui-ccc__menu-title" aria-hidden="true">
                {section.title}
              </div>
            ) : null}
            {section.rows.map((row) => {
              index += 1;
              const own = index;
              return (
                <div
                  ref={(element) => {
                    rowRefs.current[own] = element;
                  }}
                  id={`${id}-${own}`}
                  role={
                    role === "listbox"
                      ? "option"
                      : row.checked === undefined
                        ? "menuitem"
                        : "menuitemcheckbox"
                  }
                  aria-selected={role === "listbox" ? !!row.checked : undefined}
                  aria-checked={
                    role === "menu" && row.checked !== undefined ? row.checked : undefined
                  }
                  data-checked={row.checked || undefined}
                  data-tone={row.tone}
                  className="ui-ccc__option"
                  onPointerEnter={() => {
                    setActive(own);
                    setKeyboard(true);
                  }}
                  onClick={() => onPick(row.id)}
                  key={row.id}
                >
                  <span className="ui-ccc__option-logo" aria-hidden="true">
                    {row.icon}
                  </span>
                  <span className="ui-ccc__option-text">
                    <span className="ui-ccc__option-name" title={row.label} dir="auto">
                      {row.label}
                    </span>
                    {row.description ? (
                      <span className="ui-ccc__option-desc" dir="auto">
                        {row.description}
                      </span>
                    ) : null}
                  </span>
                  <span className="ui-ccc__option-check" aria-hidden="true">
                    <CheckIcon />
                  </span>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ChatComposer({
  placeholder = "Start by typing...",
  models = DEFAULT_MODELS,
  dictation = "Draft a short update for the team about this week's progress",
  onSend,
  onModelChange,
  onAttach,
  approval = "ask",
  onApprovalChange,
  onLearnMore,
  folders = DEFAULT_FOLDERS,
  folder,
  onFolderChange,
  apps = DEFAULT_APPS,
  connectedApps = ["gmail"],
  onAppsChange,
  foot,
  tray = true,
  className,
}: ChatComposerProps): ReactNode {
  const [approvalMode, setApprovalMode] = useState(approval);
  // (approval prop shadows the mode name below only inside destructuring)
  const [approvalMorph, setApprovalMorph] = useState(false);
  const [plan, setPlan] = useState(false);
  const [draft, setDraft] = useState("");
  const [currentFolder, setCurrentFolder] = useState(folder ?? null);
  const [connected, setConnected] = useState(connectedApps);
  const [model, setModel] = useState<ComposerModel | null>(models[0] ?? null);
  const [menu, setMenu] = useState<string | null>(null);
  const toggleMenu = (next: string | null): void =>
    setMenu((current) => (current === next ? null : next));
  const menuArrow =
    (which: string) =>
    (event: KeyboardEvent<HTMLButtonElement>): void => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        setMenu(which);
      }
    };
  const [recording, setRecording] = useState(false);
  const [heard, setHeard] = useState("");
  const [levels, setLevels] = useState<number[]>(emptyLevels);
  const [announce, setAnnounce] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const mirrorRef = useRef<HTMLDivElement>(null);
  const modelRef = useRef<HTMLButtonElement>(null);
  const approvalRef = useRef<HTMLButtonElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const folderRef = useRef<HTMLButtonElement>(null);
  const appsRef = useRef<HTMLButtonElement>(null);
  const [lines, setLines] = useState(MIN_LINES);

  useLayoutEffect(() => {
    const mirror = mirrorRef.current;
    if (!mirror) return;
    const saved = mirror.style.height;
    mirror.style.height = "0px";
    const next = Math.max(
      mirror.scrollHeight,
      recording ? (mirrorRef.current?.scrollHeight ?? 0) : 0,
    );
    mirror.style.height = saved;
    const lineHeight = Number.parseFloat(getComputedStyle(mirror).lineHeight) || 1;
    setLines(Math.min(MAX_LINES, Math.max(MIN_LINES, Math.round(next / lineHeight))));
  }, [draft, heard, recording]);

  const [modelMorph, setModelMorph] = useState(false);
  const lastWidth = useRef(0);
  const selectFolder = (next: string): void => {
    const nextFolder = currentFolder === next ? null : next;
    setCurrentFolder(nextFolder);
    setMenu(null);
    setAnnounce(nextFolder ? `Working in ${nextFolder}.` : "No folder selected.");
    onFolderChange?.(nextFolder!);
    folderRef.current?.focus();
  };
  const toggleApp = (id: string): void => {
    const adding = !connected.includes(id);
    const next = adding ? [...connected, id] : connected.filter((entry) => entry !== id);
    setConnected(next);
    setMenu(null);
    setAnnounce(
      `${apps.find((app) => app.id === id)?.name} ${adding ? "connected" : "disconnected"}.`,
    );
    onAppsChange?.(next);
    (tray ? appsRef : addRef).current?.focus();
  };
  const pickApproval = (id: string): void => {
    if (id !== approvalMode) setApprovalMorph(true);
    setApprovalMode(id);
    setMenu(null);
    setAnnounce(`${DEFAULT_APPROVALS.find((entry) => entry.id === id)?.label} selected.`);
    onApprovalChange?.(id);
    approvalRef.current?.focus();
  };
  const pickAdd = (id: string): void => {
    if (id === "apps") {
      setMenu("apps");
      return;
    }
    setMenu(null);
    if (id === "plan") {
      setAnnounce(plan ? "Plan mode off." : "Plan mode on.");
      setPlan(!plan);
    }
    onAttach?.(id);
    if (id === "folder" && folders.length > 0 && !foot) setMenu("folder");
    addRef.current?.focus();
  };
  const pickModel = (next: ComposerModel): void => {
    if (next.id !== model?.id) setModelMorph(true);
    setModel(next);
    setMenu(null);
    setAnnounce(`${next.name} selected.`);
    onModelChange?.(next);
    modelRef.current?.focus();
  };

  useLayoutEffect(() => {
    const face = modelRef.current;
    if (!face) return;
    const width = face.offsetWidth;
    const previous = lastWidth.current;
    lastWidth.current = width;
    if (!modelMorph || !previous || Math.abs(previous - width) < 0.5) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // react-doctor-disable-next-line no-layout-property-animation -- the model face width is animated to glide the label; height and layout are untouched.
    face.animate([{ width: `${previous}px` }, { width: `${width}px` }], {
      duration: 460,
      easing: "cubic-bezier(0.25, 1, 0.5, 1)",
    });
  }, [model?.id]);

  useEffect(() => {
    if (!recording) return undefined;
    const words = dictation.split(/\s+/).filter(Boolean);
    let at = 0;
    const type = window.setInterval(() => {
      at = Math.min(words.length, at + 1);
      setHeard(words.slice(0, at).join(" "));
    }, 320);
    const wave = window.setInterval(() => {
      setLevels((current) => [
        ...current.slice(1),
        at < words.length && Math.random() > 0.3 ? 0.3 + Math.random() * 0.7 : 0,
      ]);
    }, 120);
    return () => {
      window.clearInterval(type);
      window.clearInterval(wave);
    };
  }, [recording, dictation]);

  const startRecording = (): void => {
    setMenu(null);
    setHeard("");
    setLevels(emptyLevels());
    setRecording(true);
    setAnnounce("Recording. Press Escape to discard.");
  };
  const stopRecording = (keep: boolean): void => {
    setRecording(false);
    if (keep && heard) {
      setDraft((current) => (current.trim() ? `${current.trimEnd()} ${heard}` : heard));
      setAnnounce("Recording added to your message.");
    } else {
      setAnnounce("Recording discarded.");
    }
    setHeard("");
    textRef.current?.focus();
  };
  const hasText = draft.trim().length > 0;
  const send = (): void => {
    if (!hasText) return;
    onSend?.(draft.trim(), { model: model?.id ?? "" });
    setDraft("");
    setAnnounce("Message sent.");
    textRef.current?.focus();
  };
  const textKey = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send();
    }
  };
  const bodyKey = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.key === "Escape" && recording) {
      event.preventDefault();
      stopRecording(false);
    }
  };
  const writePointer = (
    event: KeyboardEvent<HTMLElement> | React.PointerEvent<HTMLElement>,
  ): void => {
    if ((event.target as HTMLElement).closest("button, textarea, input")) return;
    event.preventDefault();
    textRef.current?.focus();
  };

  const approvalKind =
    DEFAULT_APPROVALS.find((entry) => entry.id === approvalMode) ?? DEFAULT_APPROVALS[0]!;
  const closeMenu =
    (anchor: RefObject<HTMLElement | null>) =>
    (focusAnchor?: boolean): void => {
      setMenu(null);
      if (focusAnchor) anchor.current?.focus();
    };
  const hasText2 = hasText;

  return (
    <div
      ref={containerRef}
      className={cn("ui-ccc", className)}
      data-tray={tray ? undefined : "off"}
    >
      <section
        ref={containerRef}
        className="ui-ccc__body"
        data-recording={recording}
        style={{ "--ui-ccc-lines": lines } as React.CSSProperties}
        aria-label="Message composer"
        onKeyDown={bodyKey}
      >
        <div className="ui-ccc__write" onPointerDown={writePointer}>
          <div className="ui-ccc__field">
            <Textarea
              unstyled
              ref={textRef}
              className="ui-ccc__message"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={textKey}
              placeholder={placeholder}
              aria-label="Message"
              spellCheck={false}
              readOnly={recording}
              dir="auto"
            />
            <div ref={mirrorRef} className="ui-ccc__draft" aria-hidden="true" dir="auto">
              {draft}
              {draft && heard && !/\s$/.test(draft) ? " " : ""}
              <span className="ui-ccc__heard">{heard}</span>
            </div>
          </div>
          <div className="ui-ccc__tools">
            <div className="ui-ccc__group">
              <Button
                unstyled
                ref={addRef}
                type="button"
                className="ui-ccc__icon-btn"
                aria-label="Add"
                aria-haspopup="menu"
                aria-expanded={menu === "add"}
                onClick={() => toggleMenu("add")}
                onKeyDown={menuArrow("add")}
              >
                <AddIcon />
              </Button>
              <Button
                unstyled
                ref={approvalRef}
                type="button"
                className="ui-ccc__approval"
                data-tone={approvalKind.tone}
                aria-haspopup="listbox"
                aria-expanded={menu === "approval"}
                onClick={() => toggleMenu("approval")}
                onKeyDown={menuArrow("approval")}
              >
                <span
                  className="ui-ccc__approval-face"
                  data-morph={approvalMorph || undefined}
                  key={approvalKind.id}
                >
                  <span className="ui-ccc__approval-icon" aria-hidden="true">
                    <approvalKind.Icon />
                  </span>
                  <span className="ui-ccc__approval-text">{approvalKind.label}</span>
                </span>
              </Button>
            </div>
            <div className="ui-ccc__swap">
              <div className="ui-ccc__group ui-ccc__group--end" inert={recording}>
                {model ? (
                  <Button
                    unstyled
                    ref={modelRef}
                    type="button"
                    className="ui-ccc__model"
                    aria-haspopup="listbox"
                    aria-expanded={menu === "model"}
                    aria-label={`Model: ${model?.name ?? "none"}`}
                    onClick={() => toggleMenu("model")}
                    onKeyDown={menuArrow("model")}
                  >
                    <span
                      className="ui-ccc__model-face"
                      data-morph={modelMorph || undefined}
                      key={model.id}
                    >
                      {model.Logo && model.id !== "auto" ? (
                        <span className="ui-ccc__model-logo" aria-hidden="true">
                          <model.Logo />
                        </span>
                      ) : null}
                      <span className="ui-ccc__model-name" title={model.name} dir="auto">
                        {model.name}
                      </span>
                    </span>
                    <span className="ui-ccc__chevron" aria-hidden="true">
                      <Chevron />
                    </span>
                  </Button>
                ) : null}
                <Button
                  unstyled
                  type="button"
                  className="ui-ccc__icon-btn"
                  aria-label="Voice input"
                  onClick={startRecording}
                >
                  <MicIcon />
                </Button>
                <Button
                  unstyled
                  type="button"
                  className="ui-ccc__send"
                  aria-label="Send message"
                  disabled={!hasText2}
                  onClick={send}
                >
                  <SendIcon />
                </Button>
              </div>
              <div
                className="ui-ccc__group ui-ccc__group--end ui-ccc__group--voice"
                inert={!recording}
              >
                <span className="ui-ccc__trace" aria-hidden="true">
                  {levels.map((level, at) => (
                    <span style={{ height: Math.max(2, level * 16) }} key={at} />
                  ))}
                </span>
                <Button
                  unstyled
                  type="button"
                  className="ui-ccc__button"
                  aria-label="Discard recording"
                  onClick={() => stopRecording(false)}
                >
                  <DiscardIcon />
                </Button>
                <Button
                  unstyled
                  type="button"
                  className="ui-ccc__send"
                  aria-label="Use recording"
                  onClick={() => stopRecording(true)}
                >
                  <CheckIcon />
                </Button>
              </div>
            </div>
          </div>
        </div>
        {tray ? (
          foot ? (
            <div className="ui-ccc__foot" data-custom="">
              {foot}
            </div>
          ) : (
            <div className="ui-ccc__foot">
              {folders.length > 0 ? (
                <Button
                  unstyled
                  ref={folderRef}
                  type="button"
                  className="ui-ccc__row ui-ccc__row--folder"
                  aria-haspopup="listbox"
                  aria-expanded={menu === "folder"}
                  onClick={() => toggleMenu("folder")}
                  onKeyDown={menuArrow("folder")}
                >
                  <span className="ui-ccc__folder" aria-hidden="true">
                    <FolderMark />
                  </span>
                  <span className="ui-ccc__row-label" title={currentFolder ?? undefined} dir="auto">
                    {currentFolder ?? "Work in a folder"}
                  </span>
                </Button>
              ) : null}
              {apps.length > 0 ? (
                <Button
                  unstyled
                  ref={appsRef}
                  type="button"
                  className="ui-ccc__row ui-ccc__row--apps"
                  aria-haspopup="menu"
                  aria-expanded={menu === "apps"}
                  onClick={() => toggleMenu("apps")}
                  onKeyDown={menuArrow("apps")}
                >
                  Connect apps
                  <span className="ui-ccc__logos" aria-hidden="true">
                    {apps.slice(0, 3).map((app) => (
                      <span className="ui-ccc__logo" key={app.id}>
                        {app.Logo ? <app.Logo /> : null}
                      </span>
                    ))}
                  </span>
                </Button>
              ) : null}
            </div>
          )
        ) : null}
        <Popover
          open={menu === "add"}
          role="menu"
          label="Add to the chat"
          inline
          wide
          sections={[
            ...ADD_SECTIONS.map((section) => ({
              title: section.title,
              rows: section.rows.flatMap((row) => {
                if (!tray && row.id === "folder") {
                  if (!apps.length) return [];
                  const Logo = apps[0]!.Logo;
                  return [
                    {
                      id: "apps",
                      label: "Connect apps",
                      description: connected.length ? `${connected.length} connected` : undefined,
                      icon: Logo ? <Logo /> : undefined,
                    },
                  ];
                }
                return [
                  {
                    id: row.id,
                    label: row.label,
                    description: row.id === "plan" && plan ? "Turn off plan mode" : row.description,
                    icon: <row.Icon />,
                    checked: row.id === "plan" ? plan : undefined,
                  },
                ];
              }),
            })),
          ]}
          anchor={addRef}
          container={containerRef as RefObject<HTMLDivElement>}
          onPick={pickAdd}
          onClose={closeMenu(addRef)}
        />
        <Popover
          open={menu === "approval"}
          label="How should actions be approved?"
          head={
            <>
              <span>How should actions be approved?</span>
              <Button unstyled type="button" className="ui-ccc__menu-link" onClick={onLearnMore}>
                Learn more
              </Button>
            </>
          }
          width={468}
          align="start"
          sections={[
            {
              rows: DEFAULT_APPROVALS.map((entry) => ({
                id: entry.id,
                label: entry.label,
                description: entry.description,
                icon: <entry.Icon />,
                tone: entry.tone,
                checked: entry.id === approvalMode,
              })),
            },
          ]}
          anchor={approvalRef}
          container={containerRef as RefObject<HTMLDivElement>}
          onPick={pickApproval}
          onClose={closeMenu(approvalRef)}
        />
        {model ? (
          <Popover
            open={menu === "model"}
            label="Select a model"
            sections={[
              {
                rows: models.map((entry) => ({
                  id: entry.id,
                  label: entry.name,
                  description: entry.description,
                  icon: entry.Logo ? <entry.Logo /> : undefined,
                  checked: entry.id === model.id,
                })),
              },
            ]}
            anchor={modelRef}
            container={containerRef as RefObject<HTMLDivElement>}
            onPick={(id) => pickModel(models.find((entry) => entry.id === id) ?? model)}
            onClose={closeMenu(modelRef)}
          />
        ) : null}
        {tray && !foot && folders.length > 0 ? (
          <Popover
            open={menu === "folder"}
            label="Work in a folder"
            align="start"
            sections={[
              {
                title: "Work in a folder",
                rows: folders.map((entry) => ({
                  id: entry,
                  label: entry,
                  icon: <FolderIcon />,
                  checked: entry === currentFolder,
                })),
              },
            ]}
            anchor={folderRef}
            container={containerRef as RefObject<HTMLDivElement>}
            onPick={selectFolder}
            onClose={closeMenu(folderRef)}
          />
        ) : null}
        {(!tray || !foot) && apps.length > 0 ? (
          <Popover
            open={menu === "apps"}
            role="menu"
            label="Apps"
            align={tray ? undefined : "start"}
            sections={[
              {
                title: "Apps",
                rows: apps.map((app) => ({
                  id: app.id,
                  label: app.name,
                  icon: app.Logo ? <app.Logo /> : undefined,
                  checked: connected.includes(app.id),
                })),
              },
            ]}
            anchor={tray ? appsRef : addRef}
            container={containerRef as RefObject<HTMLDivElement>}
            onPick={toggleApp}
            onClose={closeMenu(tray ? appsRef : addRef)}
          />
        ) : null}
      </section>
      <p className="ui-ccc__sr-only" aria-live="polite">
        {announce}
      </p>
    </div>
  );
}

export { STROKE as composerStroke };
