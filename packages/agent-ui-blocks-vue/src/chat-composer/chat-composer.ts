import {
  computed,
  defineComponent,
  Fragment,
  h,
  nextTick,
  onScopeDispose,
  ref,
  shallowRef,
  useId,
  watch,
  type PropType,
  type Ref,
  type VNode,
} from "vue";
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
import { Button } from "@danzatsu/agent-ui-vue/button";
import { Textarea } from "@danzatsu/agent-ui-vue/textarea";

export interface ComposerModel {
  id: string;
  name: string;
  description?: string;
  Logo?: () => VNode;
}

export interface ComposerApp {
  id: string;
  name: string;
  Logo?: () => VNode;
}

export interface ComposerApproval {
  id: string;
  label: string;
  description: string;
  Icon: () => VNode;
  tone?: string;
}

export interface ChatComposerProps {
  placeholder?: string;
  models?: ComposerModel[];
  dictation?: string;
  onSend?: (text: string, meta: { model: string }) => void;
  onModelChange?: (model: ComposerModel) => void;
  onAttach?: (id: string) => void;
  approval?: string;
  onApprovalChange?: (id: string) => void;
  onLearnMore?: () => void;
  folders?: string[];
  folder?: string | null;
  onFolderChange?: (folder: string) => void;
  apps?: ComposerApp[];
  connectedApps?: string[];
  onAppsChange?: (ids: string[]) => void;
  foot?: VNode | null;
  tray?: boolean;
  className?: string;
}

interface MenuRow {
  id: string;
  label: string;
  description?: string;
  icon?: VNode;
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
  head?: VNode;
  sections: MenuSection[];
  anchor: Ref<HTMLElement | null>;
  container: Ref<HTMLElement | null>;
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
  rows: Array<{ id: string; label: string; description?: string; Icon: () => VNode }>;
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
        Icon: () => h(DocIcon, { color: "#3e7bfa" }),
      },
      {
        id: "pdf",
        label: "PDF",
        description: "Read, create and verify PDFs",
        Icon: () => h(DocIcon, { color: "#e5484d" }),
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

const Popover = defineComponent({
  name: "ComposerPopover",
  inheritAttrs: false,
  props: {
    open: { type: Boolean, required: true },
    role: { type: String, default: "listbox" },
    label: { type: String, required: true },
    head: { type: Object as PropType<VNode>, default: undefined },
    sections: { type: Array as PropType<MenuSection[]>, required: true },
    anchor: { type: Object as PropType<Ref<HTMLElement | null>>, required: true },
    container: { type: Object as PropType<Ref<HTMLElement | null>>, required: true },
    align: { type: String as PropType<"start" | "end">, default: "end" },
    width: { type: Number, default: 260 },
    wide: { type: Boolean, default: false },
    inline: { type: Boolean, default: false },
    onPick: { type: Function as PropType<(id: string) => void>, required: true },
    onClose: {
      type: Function as PropType<(focusAnchor?: boolean) => void>,
      required: true,
    },
  },
  setup(props) {
    const id = useId();
    const panelRef = ref<HTMLElement | null>(null);
    const rowRefs: Array<HTMLElement | null> = [];
    const rows = computed(() => props.sections.flatMap((section) => section.rows));
    const active = ref(0);
    const place = ref({
      top: 0,
      left: 0,
      width: props.width,
      up: true,
      fromTop: 0,
      fromLeft: 0,
      fromRadius: 0,
    });
    const glide = ref({ y: 0, h: 0, glide: false });
    const keyboard = ref(false);
    let shown = false;
    const visible = ref(false);
    const placing = ref(false);
    const scrollable = ref(false);
    const fresh = ref(true);
    const more = (): void => {
      const panel = panelRef.value;
      if (panel) scrollable.value = panel.scrollTop + panel.clientHeight < panel.scrollHeight - 2;
    };

    let freshTimer: ReturnType<typeof setTimeout> | undefined;

    watch(
      () => [props.open, fresh.value] as const,
      (_, __, onCleanup) => {
        if (!props.open) {
          visible.value = false;
          freshTimer = setTimeout(() => {
            fresh.value = true;
          }, 320);
          onCleanup(() => clearTimeout(freshTimer));
          return;
        }
        if (fresh.value) {
          fresh.value = false;
          return;
        }
        const anchor = props.anchor.value;
        const container = props.container.value;
        const panel = panelRef.value;
        if (!anchor || !container || !panel) return;
        const anchorRect = anchor.getBoundingClientRect();
        const containerRect = container.getBoundingClientRect();
        const clip = clipOf(container);
        const scale = containerRect.width / (container.offsetWidth || containerRect.width) || 1;
        const ideal = Math.min(
          props.wide ? container.offsetWidth : props.width,
          (clip.right - clip.left) / scale - 16,
        );
        panel.style.width = `${ideal}px`;
        panel.style.maxHeight = "";
        const widthScaled = ideal * scale;
        const heightScaled = panel.offsetHeight * scale;
        const gap = 8 * scale;
        const extra = props.wide ? -6 * scale : 0;
        const edge = 8 * scale;
        const base = props.wide ? containerRect : anchorRect;
        const spaceUp = base.top + extra - (clip.top + edge);
        const spaceDown = clip.bottom - edge - (base.bottom + gap);
        const up = props.wide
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
          props.wide
            ? containerRect.left
            : props.align === "start"
              ? anchorRect.left
              : anchorRect.right - widthScaled,
          clip.left + edge,
          clip.right - edge - height === 0 ? clip.right - edge : clip.right - edge - widthScaled,
        );
        const fromLeft = clamp(anchorRect.left - left, 0, widthScaled - 1) / scale;
        const fromTop = (up ? clamp(height - anchorRect.height, 0, height - 1) : 0) / scale;
        panel.style.maxHeight = `${height / scale}px`;
        place.value = {
          top: (top - containerRect.top) / scale,
          left: (left - containerRect.left) / scale,
          width: ideal,
          up,
          fromTop,
          fromLeft,
          fromRadius: 6,
        };
        active.value = Math.max(
          0,
          rows.value.findIndex((row) => row.checked),
        );
        keyboard.value = false;
        placing.value = true;
      },
      { flush: "post" },
    );

    watch(
      place,
      () => {
        if (props.open && !visible.value && panelRef.value) {
          getComputedStyle(panelRef.value).clipPath;
          placing.value = false;
          visible.value = true;
        }
      },
      { flush: "post" },
    );

    watch(
      visible,
      (value) => {
        if (!value) return;
        const panel = panelRef.value;
        panel?.focus({ preventScroll: true });
        if (panel?.matches(":focus-visible")) keyboard.value = true;
        more();
      },
      { flush: "post" },
    );

    watch(
      () => [active.value, props.open, keyboard.value] as const,
      () => {
        const row = rowRefs[active.value];
        if (row)
          glide.value = { y: row.offsetTop, h: row.offsetHeight, glide: shown && keyboard.value };
        const panel = panelRef.value;
        if (row && panel && props.open) {
          if (row.offsetTop < panel.scrollTop) panel.scrollTop = row.offsetTop - 4;
          else if (row.offsetTop + row.offsetHeight > panel.scrollTop + panel.clientHeight) {
            panel.scrollTop = row.offsetTop + row.offsetHeight - panel.clientHeight + 4;
          }
        }
        shown = keyboard.value;
      },
      { flush: "post" },
    );

    watch(
      () => props.open,
      (value, _, onCleanup) => {
        if (!value) return;
        const close = (event: PointerEvent): void => {
          const target = event.target as Node;
          if (!panelRef.value?.contains(target) && !props.anchor.value?.contains(target))
            props.onClose(false);
        };
        document.addEventListener("pointerdown", close);
        onCleanup(() => document.removeEventListener("pointerdown", close));
      },
      { flush: "post" },
    );

    const panelKey = (event: KeyboardEvent): void => {
      const panel = panelRef.value;
      const onPanel = event.target === panel;
      const headAction = panel?.querySelector<HTMLElement>(".ui-ccc__menu-head :is(a, button)");
      if (event.key === "Tab" && headAction && onPanel !== event.shiftKey) {
        event.preventDefault();
        (onPanel ? headAction : panel)?.focus({ preventScroll: true });
        return;
      }
      if (!onPanel && event.key !== "Tab" && event.key !== "Escape") return;
      const last = rows.value.length - 1;
      const moves: Record<string, number> = {
        ArrowDown: Math.min(last, active.value + 1),
        ArrowUp: Math.max(0, active.value - 1),
        Home: 0,
        End: last,
      };
      if (event.key in moves) {
        event.preventDefault();
        active.value = moves[event.key]!;
        keyboard.value = true;
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        props.onPick(rows.value[active.value]!.id);
      } else if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        props.onClose(true);
      } else if (event.key === "Tab") {
        props.anchor.value?.focus({ preventScroll: true });
        props.onClose(false);
      }
    };

    let index = -1;
    return () => {
      const placeNow = place.value;
      const style: Record<string, string | number | undefined> = {
        display: fresh.value ? "none" : undefined,
        top: `${placeNow.top}px`,
        left: `${placeNow.left}px`,
        width: `${placeNow.width}px`,
        "--from-top": `${placeNow.fromTop}px`,
        "--from-left": `${placeNow.fromLeft}px`,
        "--from-bottom": placeNow.up ? "0px" : `calc(100% - ${placeNow.fromRadius * 2}px)`,
        "--from-radius": `${placeNow.fromRadius}px`,
      };
      index = -1;
      return h(
        "div",
        {
          class: "ui-ccc__menu",
          "data-open": visible.value ? "true" : "false",
          "data-placing": placing.value ? "true" : "false",
          "data-up": placeNow.up ? "true" : "false",
          "data-inline": props.inline ? "true" : undefined,
          "data-above": props.wide && placeNow.up ? "true" : undefined,
          style,
          inert: visible.value ? undefined : "",
        },
        [
          h(
            "div",
            {
              ref: panelRef,
              class: "ui-ccc__menu-panel",
              role: props.role,
              tabIndex: -1,
              "aria-label": props.label,
              "aria-activedescendant": `${id}-${active.value}`,
              onKeydown: panelKey,
              onPointerleave: () => {
                keyboard.value = false;
              },
              onScroll: more,
              "data-more": scrollable.value ? "true" : undefined,
            },
            [
              h("span", {
                class: "ui-ccc__menu-fill",
                "aria-hidden": "true",
                "data-glide": glide.value.glide ? "true" : "false",
                style: {
                  transform: `translateY(${glide.value.y}px)`,
                  height: `${glide.value.h}px`,
                  opacity: Number(!!keyboard.value),
                },
              }),
              props.head ? h("div", { class: "ui-ccc__menu-head" }, [props.head]) : null,
              ...props.sections.map((section, at) =>
                h(
                  "div",
                  {
                    class: "ui-ccc__menu-section",
                    role: "group",
                    "aria-label": section.title,
                    key: at,
                  },
                  [
                    section.title
                      ? h(
                          "div",
                          { class: "ui-ccc__menu-title", "aria-hidden": "true" },
                          section.title,
                        )
                      : null,
                    ...section.rows.map((row) => {
                      index += 1;
                      const own = index;
                      return h(
                        "div",
                        {
                          ref: (element: unknown) => {
                            rowRefs[own] = element as HTMLElement | null;
                          },
                          id: `${id}-${own}`,
                          role:
                            props.role === "listbox"
                              ? "option"
                              : row.checked === undefined
                                ? "menuitem"
                                : "menuitemcheckbox",
                          "aria-selected": props.role === "listbox" ? !!row.checked : undefined,
                          "aria-checked":
                            props.role === "menu" && row.checked !== undefined
                              ? row.checked
                              : undefined,
                          "data-checked": row.checked || undefined,
                          "data-tone": row.tone,
                          class: "ui-ccc__option",
                          onPointerenter: () => {
                            active.value = own;
                            keyboard.value = true;
                          },
                          onClick: () => props.onPick(row.id),
                          key: row.id,
                        },
                        [
                          h("span", { class: "ui-ccc__option-logo", "aria-hidden": "true" }, [
                            row.icon,
                          ]),
                          h("span", { class: "ui-ccc__option-text" }, [
                            h(
                              "span",
                              {
                                class: "ui-ccc__option-name",
                                title: row.label,
                                dir: "auto",
                              },
                              row.label,
                            ),
                            row.description
                              ? h(
                                  "span",
                                  { class: "ui-ccc__option-desc", dir: "auto" },
                                  row.description,
                                )
                              : null,
                          ]),
                          h("span", { class: "ui-ccc__option-check", "aria-hidden": "true" }, [
                            h(CheckIcon),
                          ]),
                        ],
                      );
                    }),
                  ],
                ),
              ),
            ],
          ),
        ],
      );
    };
  },
});

const elRef = (target: Ref<HTMLElement | null>) => (node: unknown) => {
  const instance = node as { $el?: HTMLElement } | null;
  target.value = instance?.$el ?? (node as HTMLElement | null);
};

export const ChatComposer = defineComponent({
  name: "ChatComposer",
  inheritAttrs: false,
  props: {
    placeholder: { type: String, default: "Start by typing..." },
    models: { type: Array as PropType<ComposerModel[]>, default: () => DEFAULT_MODELS },
    dictation: {
      type: String,
      default: "Draft a short update for the team about this week's progress",
    },
    onSend: {
      type: Function as PropType<(text: string, meta: { model: string }) => void>,
      default: undefined,
    },
    onModelChange: {
      type: Function as PropType<(model: ComposerModel) => void>,
      default: undefined,
    },
    onAttach: { type: Function as PropType<(id: string) => void>, default: undefined },
    approval: { type: String, default: "ask" },
    onApprovalChange: { type: Function as PropType<(id: string) => void>, default: undefined },
    onLearnMore: { type: Function as PropType<() => void>, default: undefined },
    folders: { type: Array as PropType<string[]>, default: () => DEFAULT_FOLDERS },
    folder: { type: String, default: null },
    onFolderChange: { type: Function as PropType<(folder: string) => void>, default: undefined },
    apps: { type: Array as PropType<ComposerApp[]>, default: () => DEFAULT_APPS },
    connectedApps: { type: Array as PropType<string[]>, default: () => ["gmail"] },
    onAppsChange: { type: Function as PropType<(ids: string[]) => void>, default: undefined },
    foot: { type: Object as PropType<VNode | null>, default: undefined },
    tray: { type: Boolean, default: true },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const approvalMode = ref(props.approval);
    const approvalMorph = ref(false);
    const plan = ref(false);
    const draft = ref("");
    const currentFolder = ref<string | null>(props.folder ?? null);
    const connected = ref<string[]>(props.connectedApps);
    const model = ref<ComposerModel | null>(props.models[0] ?? null);
    const menu = ref<string | null>(null);
    const toggleMenu = (next: string | null): void => {
      menu.value = menu.value === next ? null : next;
    };
    const menuArrow =
      (which: string) =>
      (event: KeyboardEvent): void => {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          menu.value = which;
        }
      };
    const recording = ref(false);
    const heard = ref("");
    const levels = ref<number[]>(emptyLevels());
    const announce = ref("");
    const containerRef = ref<HTMLElement | null>(null);
    const textRef = ref<HTMLTextAreaElement | null>(null);
    const mirrorRef = ref<HTMLDivElement | null>(null);
    const modelRef = ref<HTMLElement | null>(null);
    const approvalRef = ref<HTMLElement | null>(null);
    const addRef = ref<HTMLElement | null>(null);
    const folderRef = ref<HTMLElement | null>(null);
    const appsRef = ref<HTMLElement | null>(null);
    const lines = ref(MIN_LINES);

    watch(
      () => [draft.value, heard.value, recording.value] as const,
      () => {
        const mirror = mirrorRef.value;
        if (!mirror) return;
        const saved = mirror.style.height;
        mirror.style.height = "0px";
        const next = Math.max(
          mirror.scrollHeight,
          recording.value ? (mirrorRef.value?.scrollHeight ?? 0) : 0,
        );
        mirror.style.height = saved;
        const lineHeight = Number.parseFloat(getComputedStyle(mirror).lineHeight) || 1;
        lines.value = Math.min(MAX_LINES, Math.max(MIN_LINES, Math.round(next / lineHeight)));
      },
      { flush: "post" },
    );

    const modelMorph = ref(false);
    let lastWidth = 0;
    const selectFolder = (next: string): void => {
      const nextFolder = currentFolder.value === next ? null : next;
      currentFolder.value = nextFolder;
      menu.value = null;
      announce.value = nextFolder ? `Working in ${nextFolder}.` : "No folder selected.";
      props.onFolderChange?.(nextFolder!);
      folderRef.value?.focus();
    };
    const toggleApp = (id: string): void => {
      const adding = !connected.value.includes(id);
      const next = adding
        ? [...connected.value, id]
        : connected.value.filter((entry) => entry !== id);
      connected.value = next;
      menu.value = null;
      announce.value = `${props.apps.find((app) => app.id === id)?.name} ${
        adding ? "connected" : "disconnected"
      }.`;
      props.onAppsChange?.(next);
      (props.tray ? appsRef : addRef).value?.focus();
    };
    const pickApproval = (id: string): void => {
      if (id !== approvalMode.value) approvalMorph.value = true;
      approvalMode.value = id;
      menu.value = null;
      announce.value = `${DEFAULT_APPROVALS.find((entry) => entry.id === id)?.label} selected.`;
      props.onApprovalChange?.(id);
      approvalRef.value?.focus();
    };
    const pickAdd = (id: string): void => {
      if (id === "apps") {
        menu.value = "apps";
        return;
      }
      menu.value = null;
      if (id === "plan") {
        announce.value = plan.value ? "Plan mode off." : "Plan mode on.";
        plan.value = !plan.value;
      }
      props.onAttach?.(id);
      if (id === "folder" && props.folders.length > 0 && !props.foot) menu.value = "folder";
      addRef.value?.focus();
    };
    const pickModel = (next: ComposerModel): void => {
      if (next.id !== model.value?.id) modelMorph.value = true;
      model.value = next;
      menu.value = null;
      announce.value = `${next.name} selected.`;
      props.onModelChange?.(next);
      modelRef.value?.focus();
    };

    watch(
      () => model.value?.id,
      () => {
        const face = modelRef.value;
        if (!face) return;
        const width = face.offsetWidth;
        const previous = lastWidth;
        lastWidth = width;
        if (!modelMorph.value || !previous || Math.abs(previous - width) < 0.5) return;
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        face.animate([{ width: `${previous}px` }, { width: `${width}px` }], {
          duration: 460,
          easing: "cubic-bezier(0.25, 1, 0.5, 1)",
        });
      },
      { flush: "post" },
    );

    watch(
      () => [recording.value, props.dictation] as const,
      (_, __, onCleanup) => {
        if (!recording.value) return;
        const words = props.dictation.split(/\s+/).filter(Boolean);
        let at = 0;
        const type = setInterval(() => {
          at = Math.min(words.length, at + 1);
          heard.value = words.slice(0, at).join(" ");
        }, 320);
        const wave = setInterval(() => {
          levels.value = [
            ...levels.value.slice(1),
            at < words.length && Math.random() > 0.3 ? 0.3 + Math.random() * 0.7 : 0,
          ];
        }, 120);
        onCleanup(() => {
          clearInterval(type);
          clearInterval(wave);
        });
      },
      { flush: "post" },
    );

    const startRecording = (): void => {
      menu.value = null;
      heard.value = "";
      levels.value = emptyLevels();
      recording.value = true;
      announce.value = "Recording. Press Escape to discard.";
    };
    const stopRecording = (keep: boolean): void => {
      recording.value = false;
      if (keep && heard.value) {
        draft.value = draft.value.trim() ? `${draft.value.trimEnd()} ${heard.value}` : heard.value;
        announce.value = "Recording added to your message.";
      } else {
        announce.value = "Recording discarded.";
      }
      heard.value = "";
      textRef.value?.focus();
    };
    const hasText = computed(() => draft.value.trim().length > 0);
    const send = (): void => {
      if (!hasText.value) return;
      props.onSend?.(draft.value.trim(), { model: model.value?.id ?? "" });
      draft.value = "";
      announce.value = "Message sent.";
      textRef.value?.focus();
    };
    const textKey = (event: KeyboardEvent): void => {
      if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        send();
      }
    };
    const bodyKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape" && recording.value) {
        event.preventDefault();
        stopRecording(false);
      }
    };
    const writePointer = (event: PointerEvent): void => {
      if ((event.target as HTMLElement).closest("button, textarea, input")) return;
      event.preventDefault();
      textRef.value?.focus();
    };

    const approvalKind = computed(
      () =>
        DEFAULT_APPROVALS.find((entry) => entry.id === approvalMode.value) ?? DEFAULT_APPROVALS[0]!,
    );
    const closeMenu =
      (anchor: Ref<HTMLElement | null>) =>
      (focusAnchor?: boolean): void => {
        menu.value = null;
        if (focusAnchor) anchor.value?.focus();
      };

    onScopeDispose(() => {
      menu.value = null;
    });

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const kind = approvalKind.value;
      const currentModel = model.value;
      const tray = props.tray;
      return h(
        "div",
        {
          ...rest,
          class: cn("ui-ccc", props.className, attrClass as string | undefined),
          "data-tray": tray ? undefined : "off",
        },
        [
          h(
            "section",
            {
              ref: containerRef,
              class: "ui-ccc__body",
              "data-recording": recording.value ? "true" : "false",
              style: { "--ui-ccc-lines": `${lines.value}` },
              "aria-label": "Message composer",
              onKeydown: bodyKey,
            },
            [
              h("div", { class: "ui-ccc__write", onPointerdown: writePointer }, [
                h("div", { class: "ui-ccc__field" }, [
                  h(Textarea, {
                    unstyled: true,
                    ref: (node: unknown) => {
                      const instance = node as { $el?: HTMLTextAreaElement } | null;
                      textRef.value = instance?.$el ?? (node as HTMLTextAreaElement | null);
                    },
                    className: "ui-ccc__message",
                    value: draft.value,
                    onInput: (event: Event) => {
                      draft.value = (event.target as HTMLTextAreaElement).value;
                    },
                    onKeydown: textKey,
                    placeholder: props.placeholder,
                    "aria-label": "Message",
                    spellcheck: "false",
                    readOnly: recording.value,
                    dir: "auto",
                  }),
                  h(
                    "div",
                    { ref: mirrorRef, class: "ui-ccc__draft", "aria-hidden": "true", dir: "auto" },
                    [
                      draft.value,
                      draft.value && heard.value && !/\s$/.test(draft.value) ? " " : "",
                      h("span", { class: "ui-ccc__heard" }, heard.value),
                    ],
                  ),
                ]),
                h("div", { class: "ui-ccc__tools" }, [
                  h("div", { class: "ui-ccc__group" }, [
                    h(
                      Button,
                      {
                        unstyled: true,
                        ref: elRef(addRef),
                        type: "button",
                        className: "ui-ccc__icon-btn",
                        "aria-label": "Add",
                        "aria-haspopup": "menu",
                        "aria-expanded": menu.value === "add",
                        onClick: () => toggleMenu("add"),
                        onKeydown: menuArrow("add"),
                      },
                      () => [h(AddIcon)],
                    ),
                    h(
                      Button,
                      {
                        unstyled: true,
                        ref: elRef(approvalRef),
                        type: "button",
                        className: "ui-ccc__approval",
                        "data-tone": kind.tone,
                        "aria-haspopup": "listbox",
                        "aria-expanded": menu.value === "approval",
                        onClick: () => toggleMenu("approval"),
                        onKeydown: menuArrow("approval"),
                      },
                      () => [
                        h(
                          "span",
                          {
                            class: "ui-ccc__approval-face",
                            "data-morph": approvalMorph.value ? "true" : undefined,
                            key: kind.id,
                          },
                          [
                            h("span", { class: "ui-ccc__approval-icon", "aria-hidden": "true" }, [
                              h(kind.Icon),
                            ]),
                            h("span", { class: "ui-ccc__approval-text" }, kind.label),
                          ],
                        ),
                      ],
                    ),
                  ]),
                  h("div", { class: "ui-ccc__swap" }, [
                    h(
                      "div",
                      {
                        class: "ui-ccc__group ui-ccc__group--end",
                        inert: recording.value ? "" : undefined,
                      },
                      [
                        currentModel
                          ? h(
                              Button,
                              {
                                unstyled: true,
                                ref: elRef(modelRef),
                                type: "button",
                                className: "ui-ccc__model",
                                "aria-haspopup": "listbox",
                                "aria-expanded": menu.value === "model",
                                "aria-label": `Model: ${currentModel.name ?? "none"}`,
                                onClick: () => toggleMenu("model"),
                                onKeydown: menuArrow("model"),
                              },
                              () => [
                                h(
                                  "span",
                                  {
                                    class: "ui-ccc__model-face",
                                    "data-morph": modelMorph.value ? "true" : undefined,
                                    key: currentModel.id,
                                  },
                                  [
                                    currentModel.Logo && currentModel.id !== "auto"
                                      ? h(
                                          "span",
                                          {
                                            class: "ui-ccc__model-logo",
                                            "aria-hidden": "true",
                                          },
                                          [h(currentModel.Logo)],
                                        )
                                      : null,
                                    h(
                                      "span",
                                      {
                                        class: "ui-ccc__model-name",
                                        title: currentModel.name,
                                        dir: "auto",
                                      },
                                      currentModel.name,
                                    ),
                                  ],
                                ),
                                h("span", { class: "ui-ccc__chevron", "aria-hidden": "true" }, [
                                  h(Chevron),
                                ]),
                              ],
                            )
                          : null,
                        h(
                          Button,
                          {
                            unstyled: true,
                            type: "button",
                            className: "ui-ccc__icon-btn",
                            "aria-label": "Voice input",
                            onClick: startRecording,
                          },
                          () => [h(MicIcon)],
                        ),
                        h(
                          Button,
                          {
                            unstyled: true,
                            type: "button",
                            className: "ui-ccc__send",
                            "aria-label": "Send message",
                            disabled: !hasText.value,
                            onClick: send,
                          },
                          () => [h(SendIcon)],
                        ),
                      ],
                    ),
                    h(
                      "div",
                      {
                        class: "ui-ccc__group ui-ccc__group--end ui-ccc__group--voice",
                        inert: recording.value ? undefined : "",
                      },
                      [
                        h(
                          "span",
                          { class: "ui-ccc__trace", "aria-hidden": "true" },
                          levels.value.map((level, at) =>
                            h("span", {
                              style: { height: `${Math.max(2, level * 16)}px` },
                              key: at,
                            }),
                          ),
                        ),
                        h(
                          Button,
                          {
                            unstyled: true,
                            type: "button",
                            className: "ui-ccc__button",
                            "aria-label": "Discard recording",
                            onClick: () => stopRecording(false),
                          },
                          () => [h(DiscardIcon)],
                        ),
                        h(
                          Button,
                          {
                            unstyled: true,
                            type: "button",
                            className: "ui-ccc__send",
                            "aria-label": "Use recording",
                            onClick: () => stopRecording(true),
                          },
                          () => [h(CheckIcon)],
                        ),
                      ],
                    ),
                  ]),
                ]),
              ]),
              tray
                ? props.foot
                  ? h("div", { class: "ui-ccc__foot", "data-custom": "" }, [props.foot])
                  : h("div", { class: "ui-ccc__foot" }, [
                      props.folders.length > 0
                        ? h(
                            Button,
                            {
                              unstyled: true,
                              ref: elRef(folderRef),
                              type: "button",
                              className: "ui-ccc__row ui-ccc__row--folder",
                              "aria-haspopup": "listbox",
                              "aria-expanded": menu.value === "folder",
                              onClick: () => toggleMenu("folder"),
                              onKeydown: menuArrow("folder"),
                            },
                            () => [
                              h("span", { class: "ui-ccc__folder", "aria-hidden": "true" }, [
                                h(FolderMark),
                              ]),
                              h(
                                "span",
                                {
                                  class: "ui-ccc__row-label",
                                  title: currentFolder.value ?? undefined,
                                  dir: "auto",
                                },
                                currentFolder.value ?? "Work in a folder",
                              ),
                            ],
                          )
                        : null,
                      props.apps.length > 0
                        ? h(
                            Button,
                            {
                              unstyled: true,
                              ref: elRef(appsRef),
                              type: "button",
                              className: "ui-ccc__row ui-ccc__row--apps",
                              "aria-haspopup": "menu",
                              "aria-expanded": menu.value === "apps",
                              onClick: () => toggleMenu("apps"),
                              onKeydown: menuArrow("apps"),
                            },
                            () => [
                              "Connect apps",
                              h("span", { class: "ui-ccc__logos", "aria-hidden": "true" }, [
                                ...props.apps
                                  .slice(0, 3)
                                  .map((app) =>
                                    h("span", { class: "ui-ccc__logo", key: app.id }, [
                                      app.Logo ? h(app.Logo) : null,
                                    ]),
                                  ),
                              ]),
                            ],
                          )
                        : null,
                    ])
                : null,
              h(Popover, {
                open: menu.value === "add",
                role: "menu",
                label: "Add to the chat",
                inline: true,
                wide: true,
                sections: ADD_SECTIONS.map((section) => ({
                  title: section.title,
                  rows: section.rows.flatMap((entry) => {
                    if (!tray && entry.id === "folder") {
                      if (!props.apps.length) return [];
                      const Logo = props.apps[0]!.Logo;
                      return [
                        {
                          id: "apps",
                          label: "Connect apps",
                          description: connected.value.length
                            ? `${connected.value.length} connected`
                            : undefined,
                          icon: Logo ? h(Logo) : undefined,
                        },
                      ];
                    }
                    return [
                      {
                        id: entry.id,
                        label: entry.label,
                        description:
                          entry.id === "plan" && plan.value
                            ? "Turn off plan mode"
                            : entry.description,
                        icon: h(entry.Icon),
                        checked: entry.id === "plan" ? plan.value : undefined,
                      },
                    ];
                  }),
                })),
                anchor: addRef,
                container: containerRef,
                onPick: pickAdd,
                onClose: closeMenu(addRef),
              }),
              h(Popover, {
                open: menu.value === "approval",
                label: "How should actions be approved?",
                head: h(Fragment, null, [
                  h("span", null, "How should actions be approved?"),
                  h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      className: "ui-ccc__menu-link",
                      onClick: props.onLearnMore,
                    },
                    () => "Learn more",
                  ),
                ]),
                width: 468,
                align: "start",
                sections: [
                  {
                    rows: DEFAULT_APPROVALS.map((entry) => ({
                      id: entry.id,
                      label: entry.label,
                      description: entry.description,
                      icon: h(entry.Icon),
                      tone: entry.tone,
                      checked: entry.id === approvalMode.value,
                    })),
                  },
                ],
                anchor: approvalRef,
                container: containerRef,
                onPick: pickApproval,
                onClose: closeMenu(approvalRef),
              }),
              currentModel
                ? h(Popover, {
                    open: menu.value === "model",
                    label: "Select a model",
                    sections: [
                      {
                        rows: props.models.map((entry) => ({
                          id: entry.id,
                          label: entry.name,
                          description: entry.description,
                          icon: entry.Logo ? h(entry.Logo) : undefined,
                          checked: entry.id === currentModel.id,
                        })),
                      },
                    ],
                    anchor: modelRef,
                    container: containerRef,
                    onPick: (id: string) =>
                      pickModel(props.models.find((entry) => entry.id === id) ?? currentModel),
                    onClose: closeMenu(modelRef),
                  })
                : null,
              tray && !props.foot && props.folders.length > 0
                ? h(Popover, {
                    open: menu.value === "folder",
                    label: "Work in a folder",
                    align: "start",
                    sections: [
                      {
                        title: "Work in a folder",
                        rows: props.folders.map((entry) => ({
                          id: entry,
                          label: entry,
                          icon: h(FolderIcon),
                          checked: entry === currentFolder.value,
                        })),
                      },
                    ],
                    anchor: folderRef,
                    container: containerRef,
                    onPick: selectFolder,
                    onClose: closeMenu(folderRef),
                  })
                : null,
              (!tray || !props.foot) && props.apps.length > 0
                ? h(Popover, {
                    open: menu.value === "apps",
                    role: "menu",
                    label: "Apps",
                    align: tray ? "end" : "start",
                    sections: [
                      {
                        title: "Apps",
                        rows: props.apps.map((app) => ({
                          id: app.id,
                          label: app.name,
                          icon: app.Logo ? h(app.Logo) : undefined,
                          checked: connected.value.includes(app.id),
                        })),
                      },
                    ],
                    anchor: tray ? appsRef : addRef,
                    container: containerRef,
                    onPick: toggleApp,
                    onClose: closeMenu(tray ? appsRef : addRef),
                  })
                : null,
            ],
          ),
          h("p", { class: "ui-ccc__sr-only", "aria-live": "polite" }, announce.value),
        ],
      );
    };
  },
});

export { STROKE as composerStroke };
