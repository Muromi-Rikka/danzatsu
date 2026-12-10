/* oxlint-disable react/refs react/purity react/exhaustive-effect-dependencies react-hooks/exhaustive-deps react/set-state-in-effect react/immutability react/no-object-type-as-default-prop react/no-array-index-key oxc/no-map-spread jsx-a11y/click-events-have-key-events jsx-a11y/interactive-supports-focus jsx-a11y/control-has-associated-label unicorn/prefer-add-event-listener unicorn/no-useless-spread unicorn/no-array-sort eslint/no-extra-boolean-cast eslint/no-unused-expressions typescript/no-unnecessary-type-assertion typescript/no-unnecessary-type-conversion typescript/no-unsafe-type-assertion */

import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  untrack,
} from "solid-js";
import type { JSX } from "@solidjs/web";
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
import { Button } from "@danzatsu/agent-ui-solid/button";
import { Textarea } from "@danzatsu/agent-ui-solid/textarea";

export interface ComposerModel {
  id: string;
  name: string;
  description?: string;
  Logo?: () => JSX.Element;
}

export interface ComposerApp {
  id: string;
  name: string;
  Logo?: () => JSX.Element;
}

export interface ComposerApproval {
  id: string;
  label: string;
  description: string;
  Icon: () => JSX.Element;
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
  foot?: JSX.Element;
  tray?: boolean;
  className?: string;
}

interface MenuRow {
  id: string;
  label: string;
  description?: string;
  icon?: JSX.Element;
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
  head?: JSX.Element;
  sections: MenuSection[];
  anchor: () => HTMLElement | undefined;
  container: () => HTMLElement | undefined;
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
  rows: Array<{ id: string; label: string; description?: string; Icon: () => JSX.Element }>;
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

function Popover(props: PopoverProps): JSX.Element {
  const id = createUniqueId();
  let panelElement: HTMLDivElement | undefined;
  const rowRefs: Array<HTMLDivElement | undefined> = [];
  const [active, setActive] = createSignal(0);
  const [place, setPlace] = createSignal({
    top: 0,
    left: 0,
    width: 260,
    up: true,
    fromTop: 0,
    fromLeft: 0,
    fromRadius: 0,
  });
  const [glide, setGlide] = createSignal({ y: 0, h: 0, glide: false });
  const [keyboard, setKeyboard] = createSignal(false);
  let shown = false;
  const [visible, setVisible] = createSignal(false);
  const [placing, setPlacing] = createSignal(false);
  const [scrollable, setScrollable] = createSignal(false);
  const [fresh, setFresh] = createSignal(true);

  const role = (): string => (props.role === undefined ? "listbox" : props.role);
  const rows = createMemo(() => props.sections.flatMap((section) => section.rows));
  const sectionsIndexed = createMemo(() => {
    let offset = 0;
    return props.sections.map((section) => {
      const indexed = section.rows.map((row, at) => ({ row, own: offset + at }));
      offset += section.rows.length;
      return { title: section.title, rows: indexed };
    });
  });

  const more = (): void => {
    const panel = panelElement;
    if (panel) setScrollable(panel.scrollTop + panel.clientHeight < panel.scrollHeight - 2);
  };

  createEffect(
    () => {
      const anchor = props.anchor();
      const container = props.container();
      return [
        props.open,
        fresh(),
        anchor,
        container,
        props.align === undefined ? "end" : props.align,
        props.width === undefined ? 260 : props.width,
        props.wide === undefined ? false : props.wide,
        rows().findIndex((row) => row.checked),
      ] as const;
    },
    ([open, isFresh, anchor, container, align, width, wide, checkedAt]) => {
      if (!open) {
        setVisible(() => false);
        const timer = window.setTimeout(() => setFresh(() => true), 320);
        return () => window.clearTimeout(timer);
      }
      if (isFresh) {
        setFresh(() => false);
        return undefined;
      }
      const panel = panelElement;
      if (!anchor || !container || !panel) return undefined;
      const anchorRect = anchor.getBoundingClientRect();
      const containerRect = container.getBoundingClientRect();
      const clip = clipOf(container);
      const scale = containerRect.width / (container.offsetWidth || containerRect.width) || 1;
      const ideal = Math.min(
        wide ? container.offsetWidth : width,
        (clip.right - clip.left) / scale - 16,
      );
      panel.style.width = `${ideal}px`;
      panel.style.maxHeight = "";
      const widthScaled = ideal * scale;
      const heightScaled = panel.offsetHeight * scale;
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
      panel.style.maxHeight = `${height / scale}px`;
      setPlace({
        top: (top - containerRect.top) / scale,
        left: (left - containerRect.left) / scale,
        width: ideal,
        up,
        fromTop,
        fromLeft,
        fromRadius: 6,
      });
      setActive(Math.max(0, checkedAt));
      setKeyboard(false);
      setPlacing(true);
      return undefined;
    },
  );

  createEffect(
    () => [place(), props.open, visible()] as const,
    ([, open, isVisible]) => {
      if (open && !isVisible && panelElement) {
        getComputedStyle(panelElement).clipPath; // forces the style flush the placement math reads below
        setPlacing(false);
        setVisible(true);
      }
      return undefined;
    },
  );

  createEffect(
    () => visible(),
    (isVisible) => {
      if (!isVisible) return undefined;
      panelElement?.focus({ preventScroll: true });
      if (panelElement?.matches(":focus-visible")) setKeyboard(true);
      more();
      return undefined;
    },
  );

  createEffect(
    () => [active(), props.open, keyboard()] as const,
    ([current, open, isKeyboard]) => {
      const row = rowRefs[current];
      if (row) setGlide({ y: row.offsetTop, h: row.offsetHeight, glide: shown && isKeyboard });
      const panel = panelElement;
      if (row && panel && open) {
        if (row.offsetTop < panel.scrollTop) panel.scrollTop = row.offsetTop - 4;
        else if (row.offsetTop + row.offsetHeight > panel.scrollTop + panel.clientHeight) {
          panel.scrollTop = row.offsetTop + row.offsetHeight - panel.clientHeight + 4;
        }
      }
      shown = isKeyboard;
      return undefined;
    },
  );

  createEffect(
    () => props.open,
    (open) => {
      if (!open) return undefined;
      const close = (event: PointerEvent): void => {
        const target = event.target as Node;
        if (!panelElement?.contains(target) && !props.anchor()?.contains(target)) {
          props.onClose(false);
        }
      };
      document.addEventListener("pointerdown", close);
      return () => document.removeEventListener("pointerdown", close);
    },
  );

  const panelKey = (event: KeyboardEvent & { currentTarget: HTMLDivElement }): void => {
    const onPanel = event.target === panelElement;
    const headAction = panelElement?.querySelector<HTMLElement>(
      ".ui-ccc__menu-head :is(a, button)",
    );
    if (event.key === "Tab" && headAction && onPanel !== event.shiftKey) {
      event.preventDefault();
      (onPanel ? headAction : panelElement)?.focus({ preventScroll: true });
      return;
    }
    if (!onPanel && event.key !== "Tab" && event.key !== "Escape") return;
    const list = rows();
    const last = list.length - 1;
    const moves: Record<string, number> = {
      ArrowDown: Math.min(last, active() + 1),
      ArrowUp: Math.max(0, active() - 1),
      Home: 0,
      End: last,
    };
    if (event.key in moves) {
      event.preventDefault();
      setActive(moves[event.key]!);
      setKeyboard(true);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      props.onPick(list[active()]!.id);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      props.onClose(true);
    } else if (event.key === "Tab") {
      props.anchor()?.focus({ preventScroll: true });
      props.onClose(false);
    }
  };

  return (
    <div
      class="ui-ccc__menu"
      data-open={visible() ? "true" : "false"}
      data-placing={placing() ? "true" : "false"}
      data-up={place().up ? "true" : "false"}
      data-inline={props.inline ? "true" : undefined}
      data-above={props.wide && place().up ? "true" : undefined}
      style={
        {
          display: fresh() ? "none" : undefined,
          top: `${place().top}px`,
          left: `${place().left}px`,
          width: `${place().width}px`,
          "--from-top": `${place().fromTop}px`,
          "--from-left": `${place().fromLeft}px`,
          "--from-bottom": place().up ? "0px" : `calc(100% - ${place().fromRadius * 2}px)`,
          "--from-radius": `${place().fromRadius}px`,
        } as JSX.CSSProperties
      }
      inert={!visible()}
    >
      <div
        ref={(element) => {
          panelElement = element;
        }}
        class="ui-ccc__menu-panel"
        role={role() as "listbox" | "menu"}
        tabindex={-1}
        aria-label={props.label}
        aria-activedescendant={`${id}-${active()}`}
        onKeyDown={panelKey}
        onPointerLeave={() => setKeyboard(false)}
        onScroll={more}
        data-more={scrollable() ? "true" : undefined}
      >
        <span
          class="ui-ccc__menu-fill"
          aria-hidden="true"
          data-glide={glide().glide ? "true" : "false"}
          style={{
            transform: `translateY(${glide().y}px)`,
            height: `${glide().h}px`,
            opacity: Number(!!keyboard()),
          }}
        />
        {props.head ? <div class="ui-ccc__menu-head">{props.head}</div> : null}
        <For each={sectionsIndexed()}>
          {(section) => (
            <div class="ui-ccc__menu-section" role="group" aria-label={section.title}>
              {section.title ? (
                <div class="ui-ccc__menu-title" aria-hidden="true">
                  {section.title}
                </div>
              ) : null}
              <For each={section.rows}>
                {(entry) => (
                  <div
                    ref={(element) => {
                      rowRefs[entry.own] = element;
                    }}
                    id={`${id}-${entry.own}`}
                    role={
                      role() === "listbox"
                        ? "option"
                        : entry.row.checked === undefined
                          ? "menuitem"
                          : "menuitemcheckbox"
                    }
                    aria-selected={
                      role() === "listbox" ? (entry.row.checked ? "true" : "false") : undefined
                    }
                    aria-checked={
                      role() === "menu" && entry.row.checked !== undefined
                        ? entry.row.checked
                          ? "true"
                          : "false"
                        : undefined
                    }
                    data-checked={entry.row.checked ? "true" : undefined}
                    data-tone={entry.row.tone}
                    class="ui-ccc__option"
                    onPointerEnter={() => {
                      setActive(entry.own);
                      setKeyboard(true);
                    }}
                    onClick={() => props.onPick(entry.row.id)}
                  >
                    <span class="ui-ccc__option-logo" aria-hidden="true">
                      {entry.row.icon}
                    </span>
                    <span class="ui-ccc__option-text">
                      <span class="ui-ccc__option-name" title={entry.row.label} dir="auto">
                        {entry.row.label}
                      </span>
                      {entry.row.description ? (
                        <span class="ui-ccc__option-desc" dir="auto">
                          {entry.row.description}
                        </span>
                      ) : null}
                    </span>
                    <span class="ui-ccc__option-check" aria-hidden="true">
                      <CheckIcon />
                    </span>
                  </div>
                )}
              </For>
            </div>
          )}
        </For>
      </div>
    </div>
  );
}

export function ChatComposer(props: ChatComposerProps): JSX.Element {
  const models = (): ComposerModel[] => props.models ?? DEFAULT_MODELS;
  const folders = (): string[] => props.folders ?? DEFAULT_FOLDERS;
  const apps = (): ComposerApp[] => props.apps ?? DEFAULT_APPS;
  const tray = (): boolean => (props.tray === undefined ? true : props.tray);
  const dictation = (): string =>
    props.dictation ?? "Draft a short update for the team about this week's progress";

  const [approvalMode, setApprovalMode] = createSignal(untrack(() => props.approval ?? "ask"));
  // (approval prop shadows the mode name below only inside destructuring)
  const [approvalMorph, setApprovalMorph] = createSignal(false);
  const [plan, setPlan] = createSignal(false);
  const [draft, setDraft] = createSignal("");
  const [currentFolder, setCurrentFolder] = createSignal<string | null>(
    untrack(() => props.folder ?? null),
  );
  const [connected, setConnected] = createSignal<string[]>(
    untrack(() => props.connectedApps ?? ["gmail"]),
  );
  const [model, setModel] = createSignal<ComposerModel | null>(untrack(() => models()[0] ?? null));
  const [menu, setMenu] = createSignal<string | null>(null);
  const toggleMenu = (next: string | null): void => {
    setMenu((current) => (current === next ? null : next));
  };
  const menuArrow =
    (which: string) =>
    (event: KeyboardEvent & { currentTarget: HTMLButtonElement }): void => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        setMenu(which);
      }
    };
  const [recording, setRecording] = createSignal(false);
  const [heard, setHeard] = createSignal("");
  const [levels, setLevels] = createSignal<number[]>(emptyLevels);
  const [announce, setAnnounce] = createSignal("");
  let body: HTMLElement | undefined;
  let textarea: HTMLTextAreaElement | undefined;
  let mirror: HTMLDivElement | undefined;
  let modelButton: HTMLButtonElement | undefined;
  let approvalButton: HTMLButtonElement | undefined;
  let addButton: HTMLButtonElement | undefined;
  let folderButton: HTMLButtonElement | undefined;
  let appsButton: HTMLButtonElement | undefined;
  const [lines, setLines] = createSignal(MIN_LINES);

  createEffect(
    () => [draft(), heard(), recording()] as const,
    ([, , isRecording]) => {
      const element = mirror;
      if (!element) return undefined;
      const saved = element.style.height;
      element.style.height = "0px";
      const next = Math.max(element.scrollHeight, isRecording ? element.scrollHeight : 0);
      element.style.height = saved;
      const lineHeight = Number.parseFloat(getComputedStyle(element).lineHeight) || 1;
      setLines(Math.min(MAX_LINES, Math.max(MIN_LINES, Math.round(next / lineHeight))));
      return undefined;
    },
  );

  const [modelMorph, setModelMorph] = createSignal(false);
  let lastWidth = 0;
  const selectFolder = (next: string): void => {
    const nextFolder = currentFolder() === next ? null : next;
    setCurrentFolder(() => nextFolder);
    setMenu(() => null);
    setAnnounce(() => (nextFolder ? `Working in ${nextFolder}.` : "No folder selected."));
    props.onFolderChange?.(nextFolder!);
    folderButton?.focus();
  };
  const toggleApp = (id: string): void => {
    const list = connected();
    const adding = !list.includes(id);
    const next = adding ? [...list, id] : list.filter((entry) => entry !== id);
    setConnected(() => next);
    setMenu(() => null);
    setAnnounce(
      () =>
        `${apps().find((app) => app.id === id)?.name} ${adding ? "connected" : "disconnected"}.`,
    );
    props.onAppsChange?.(next);
    (tray() ? appsButton : addButton)?.focus();
  };
  const pickApproval = (id: string): void => {
    if (id !== approvalMode()) setApprovalMorph(true);
    setApprovalMode(() => id);
    setMenu(() => null);
    setAnnounce(() => `${DEFAULT_APPROVALS.find((entry) => entry.id === id)?.label} selected.`);
    props.onApprovalChange?.(id);
    approvalButton?.focus();
  };
  const pickAdd = (id: string): void => {
    if (id === "apps") {
      setMenu("apps");
      return;
    }
    setMenu(() => null);
    if (id === "plan") {
      setAnnounce(() => (plan() ? "Plan mode off." : "Plan mode on."));
      setPlan((value) => !value);
    }
    props.onAttach?.(id);
    if (id === "folder" && folders().length > 0 && !props.foot) setMenu("folder");
    addButton?.focus();
  };
  const pickModel = (next: ComposerModel): void => {
    if (next.id !== model()?.id) setModelMorph(true);
    setModel(() => next);
    setMenu(() => null);
    setAnnounce(() => `${next.name} selected.`);
    props.onModelChange?.(next);
    modelButton?.focus();
  };

  createEffect(
    () => [model()?.id, modelMorph()] as const,
    ([, isMorph]) => {
      const face = modelButton;
      if (!face) return undefined;
      const width = face.offsetWidth;
      const previous = lastWidth;
      lastWidth = width;
      if (!isMorph || !previous || Math.abs(previous - width) < 0.5) return undefined;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
      face.animate([{ width: `${previous}px` }, { width: `${width}px` }], {
        duration: 460,
        easing: "cubic-bezier(0.25, 1, 0.5, 1)",
      });
      return undefined;
    },
  );

  createEffect(
    () => [recording(), dictation()] as const,
    ([isRecording, sentence]) => {
      if (!isRecording) return undefined;
      const words = sentence.split(/\s+/).filter(Boolean);
      let at = 0;
      const type = window.setInterval(() => {
        at = Math.min(words.length, at + 1);
        setHeard(() => words.slice(0, at).join(" "));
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
    },
  );

  const startRecording = (): void => {
    setMenu(() => null);
    setHeard(() => "");
    setLevels(() => emptyLevels());
    setRecording(() => true);
    setAnnounce(() => "Recording. Press Escape to discard.");
  };
  const stopRecording = (keep: boolean): void => {
    setRecording(() => false);
    if (keep && heard()) {
      setDraft((current) => (current.trim() ? `${current.trimEnd()} ${heard()}` : heard()));
      setAnnounce(() => "Recording added to your message.");
    } else {
      setAnnounce(() => "Recording discarded.");
    }
    setHeard(() => "");
    textarea?.focus();
  };
  const hasText = (): boolean => draft().trim().length > 0;
  const send = (): void => {
    if (!hasText()) return;
    props.onSend?.(draft().trim(), { model: model()?.id ?? "" });
    setDraft(() => "");
    setAnnounce(() => "Message sent.");
    textarea?.focus();
  };
  const textKey = (event: KeyboardEvent & { currentTarget: HTMLTextAreaElement }): void => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      send();
    }
  };
  const bodyKey = (event: KeyboardEvent & { currentTarget: HTMLElement }): void => {
    if (event.key === "Escape" && recording()) {
      event.preventDefault();
      stopRecording(false);
    }
  };
  const writePointer = (event: PointerEvent & { currentTarget: HTMLElement }): void => {
    if ((event.target as HTMLElement).closest("button, textarea, input")) return;
    event.preventDefault();
    textarea?.focus();
  };

  const approvalKind = createMemo(
    () => DEFAULT_APPROVALS.find((entry) => entry.id === approvalMode()) ?? DEFAULT_APPROVALS[0]!,
  );
  const closeMenu =
    (anchor: () => HTMLElement | undefined) =>
    (focusAnchor?: boolean): void => {
      setMenu(() => null);
      if (focusAnchor) anchor()?.focus();
    };

  const addSections = createMemo((): MenuSection[] =>
    ADD_SECTIONS.map((section) => ({
      title: section.title,
      rows: section.rows.flatMap((row): MenuRow[] => {
        if (!tray() && row.id === "folder") {
          if (!apps().length) return [];
          const Logo = apps()[0]!.Logo;
          return [
            {
              id: "apps",
              label: "Connect apps",
              description: connected().length ? `${connected().length} connected` : undefined,
              icon: Logo ? Logo() : undefined,
            },
          ];
        }
        return [
          {
            id: row.id,
            label: row.label,
            description: row.id === "plan" && plan() ? "Turn off plan mode" : row.description,
            icon: row.Icon(),
            checked: row.id === "plan" ? plan() : undefined,
          },
        ];
      }),
    })),
  );

  const approvalSections = createMemo((): MenuSection[] => [
    {
      rows: DEFAULT_APPROVALS.map((entry) => ({
        id: entry.id,
        label: entry.label,
        description: entry.description,
        icon: entry.Icon(),
        tone: entry.tone,
        checked: entry.id === approvalMode(),
      })),
    },
  ]);

  const modelSections = createMemo((): MenuSection[] => {
    const selected = model();
    return [
      {
        rows: models().map((entry) => ({
          id: entry.id,
          label: entry.name,
          description: entry.description,
          icon: entry.Logo ? entry.Logo() : undefined,
          checked: entry.id === selected?.id,
        })),
      },
    ];
  });

  const folderSections = createMemo((): MenuSection[] => [
    {
      title: "Work in a folder",
      rows: folders().map((entry) => ({
        id: entry,
        label: entry,
        icon: <FolderIcon />,
        checked: entry === currentFolder(),
      })),
    },
  ]);

  const appsSections = createMemo((): MenuSection[] => [
    {
      title: "Apps",
      rows: apps().map((app) => ({
        id: app.id,
        label: app.name,
        icon: app.Logo ? app.Logo() : undefined,
        checked: connected().includes(app.id),
      })),
    },
  ]);

  return (
    <div class={cn("ui-ccc", props.className)} data-tray={tray() ? undefined : "off"}>
      <section
        ref={(element) => {
          body = element;
        }}
        class="ui-ccc__body"
        data-recording={recording() ? "true" : "false"}
        style={{ "--ui-ccc-lines": lines() } as JSX.CSSProperties}
        aria-label="Message composer"
        onKeyDown={bodyKey}
      >
        <div class="ui-ccc__write" onPointerDown={writePointer}>
          <div class="ui-ccc__field">
            <Textarea
              unstyled
              ref={(element) => {
                textarea = element;
              }}
              class="ui-ccc__message"
              value={draft()}
              onInput={(event) => setDraft(() => event.currentTarget.value)}
              onKeyDown={textKey}
              placeholder={props.placeholder ?? "Start by typing..."}
              aria-label="Message"
              spellcheck={false}
              readonly={recording()}
              dir="auto"
            />
            <div
              ref={(element) => {
                mirror = element;
              }}
              class="ui-ccc__draft"
              aria-hidden="true"
              dir="auto"
            >
              {draft()}
              {draft() && heard() && !/\s$/.test(draft()) ? " " : ""}
              <span class="ui-ccc__heard">{heard()}</span>
            </div>
          </div>
          <div class="ui-ccc__tools">
            <div class="ui-ccc__group">
              <Button
                unstyled
                ref={(element) => {
                  addButton = element;
                }}
                type="button"
                class="ui-ccc__icon-btn"
                aria-label="Add"
                aria-haspopup="menu"
                aria-expanded={menu() === "add" ? "true" : "false"}
                onClick={() => toggleMenu("add")}
                onKeyDown={menuArrow("add")}
              >
                <AddIcon />
              </Button>
              <Button
                unstyled
                ref={(element) => {
                  approvalButton = element;
                }}
                type="button"
                class="ui-ccc__approval"
                data-tone={approvalKind().tone}
                aria-haspopup="listbox"
                aria-expanded={menu() === "approval" ? "true" : "false"}
                onClick={() => toggleMenu("approval")}
                onKeyDown={menuArrow("approval")}
              >
                <Show when={approvalKind()} keyed>
                  {(kind) => (
                    <span
                      class="ui-ccc__approval-face"
                      data-morph={approvalMorph() ? "true" : undefined}
                    >
                      <span class="ui-ccc__approval-icon" aria-hidden="true">
                        {kind.Icon()}
                      </span>
                      <span class="ui-ccc__approval-text">{kind.label}</span>
                    </span>
                  )}
                </Show>
              </Button>
            </div>
            <div class="ui-ccc__swap">
              <div class="ui-ccc__group ui-ccc__group--end" inert={recording()}>
                {model() ? (
                  <Button
                    unstyled
                    ref={(element) => {
                      modelButton = element;
                    }}
                    type="button"
                    class="ui-ccc__model"
                    aria-haspopup="listbox"
                    aria-expanded={menu() === "model" ? "true" : "false"}
                    aria-label={`Model: ${model()?.name ?? "none"}`}
                    onClick={() => toggleMenu("model")}
                    onKeyDown={menuArrow("model")}
                  >
                    <Show when={model()} keyed>
                      {(current) => (
                        <span
                          class="ui-ccc__model-face"
                          data-morph={modelMorph() ? "true" : undefined}
                        >
                          {current.Logo && current.id !== "auto" ? (
                            <span class="ui-ccc__model-logo" aria-hidden="true">
                              {current.Logo()}
                            </span>
                          ) : null}
                          <span class="ui-ccc__model-name" title={current.name} dir="auto">
                            {current.name}
                          </span>
                        </span>
                      )}
                    </Show>
                    <span class="ui-ccc__chevron" aria-hidden="true">
                      <Chevron />
                    </span>
                  </Button>
                ) : null}
                <Button
                  unstyled
                  type="button"
                  class="ui-ccc__icon-btn"
                  aria-label="Voice input"
                  onClick={startRecording}
                >
                  <MicIcon />
                </Button>
                <Button
                  unstyled
                  type="button"
                  class="ui-ccc__send"
                  aria-label="Send message"
                  disabled={!hasText()}
                  onClick={send}
                >
                  <SendIcon />
                </Button>
              </div>
              <div
                class="ui-ccc__group ui-ccc__group--end ui-ccc__group--voice"
                inert={!recording()}
              >
                <span class="ui-ccc__trace" aria-hidden="true">
                  <For each={levels()}>
                    {(level) => <span style={{ height: `${Math.max(2, level * 16)}px` }} />}
                  </For>
                </span>
                <Button
                  unstyled
                  type="button"
                  class="ui-ccc__button"
                  aria-label="Discard recording"
                  onClick={() => stopRecording(false)}
                >
                  <DiscardIcon />
                </Button>
                <Button
                  unstyled
                  type="button"
                  class="ui-ccc__send"
                  aria-label="Use recording"
                  onClick={() => stopRecording(true)}
                >
                  <CheckIcon />
                </Button>
              </div>
            </div>
          </div>
        </div>
        {tray() ? (
          props.foot ? (
            <div class="ui-ccc__foot" data-custom="">
              {props.foot}
            </div>
          ) : (
            <div class="ui-ccc__foot">
              {folders().length > 0 ? (
                <Button
                  unstyled
                  ref={(element) => {
                    folderButton = element;
                  }}
                  type="button"
                  class="ui-ccc__row ui-ccc__row--folder"
                  aria-haspopup="listbox"
                  aria-expanded={menu() === "folder" ? "true" : "false"}
                  onClick={() => toggleMenu("folder")}
                  onKeyDown={menuArrow("folder")}
                >
                  <span class="ui-ccc__folder" aria-hidden="true">
                    <FolderMark />
                  </span>
                  <span class="ui-ccc__row-label" title={currentFolder() ?? undefined} dir="auto">
                    {currentFolder() ?? "Work in a folder"}
                  </span>
                </Button>
              ) : null}
              {apps().length > 0 ? (
                <Button
                  unstyled
                  ref={(element) => {
                    appsButton = element;
                  }}
                  type="button"
                  class="ui-ccc__row ui-ccc__row--apps"
                  aria-haspopup="menu"
                  aria-expanded={menu() === "apps" ? "true" : "false"}
                  onClick={() => toggleMenu("apps")}
                  onKeyDown={menuArrow("apps")}
                >
                  Connect apps
                  <span class="ui-ccc__logos" aria-hidden="true">
                    <For each={apps().slice(0, 3)}>
                      {(app) => <span class="ui-ccc__logo">{app.Logo ? app.Logo() : null}</span>}
                    </For>
                  </span>
                </Button>
              ) : null}
            </div>
          )
        ) : null}
        <Popover
          open={menu() === "add"}
          role="menu"
          label="Add to the chat"
          inline
          wide
          sections={addSections()}
          anchor={() => addButton}
          container={() => body}
          onPick={pickAdd}
          onClose={closeMenu(() => addButton)}
        />
        <Popover
          open={menu() === "approval"}
          label="How should actions be approved?"
          head={
            <>
              <span>How should actions be approved?</span>
              <Button
                unstyled
                type="button"
                class="ui-ccc__menu-link"
                onClick={() => props.onLearnMore?.()}
              >
                Learn more
              </Button>
            </>
          }
          width={468}
          align="start"
          sections={approvalSections()}
          anchor={() => approvalButton}
          container={() => body}
          onPick={pickApproval}
          onClose={closeMenu(() => approvalButton)}
        />
        {model() ? (
          <Popover
            open={menu() === "model"}
            label="Select a model"
            sections={modelSections()}
            anchor={() => modelButton}
            container={() => body}
            onPick={(id) => pickModel(models().find((entry) => entry.id === id) ?? model()!)}
            onClose={closeMenu(() => modelButton)}
          />
        ) : null}
        {tray() && !props.foot && folders().length > 0 ? (
          <Popover
            open={menu() === "folder"}
            label="Work in a folder"
            align="start"
            sections={folderSections()}
            anchor={() => folderButton}
            container={() => body}
            onPick={selectFolder}
            onClose={closeMenu(() => folderButton)}
          />
        ) : null}
        {(!tray() || !props.foot) && apps().length > 0 ? (
          <Popover
            open={menu() === "apps"}
            role="menu"
            label="Apps"
            align={tray() ? undefined : "start"}
            sections={appsSections()}
            anchor={() => (tray() ? appsButton : addButton)}
            container={() => body}
            onPick={toggleApp}
            onClose={closeMenu(() => (tray() ? appsButton : addButton))}
          />
        ) : null}
      </section>
      <p class="ui-ccc__sr-only" aria-live="polite">
        {announce()}
      </p>
    </div>
  );
}

export { STROKE as composerStroke };
