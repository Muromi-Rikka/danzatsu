import { NgTemplateOutlet } from "@angular/common";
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
  TemplateRef,
  viewChild,
} from "@angular/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/chat-composer/chat-composer.css";
import { ComposerIcon } from "./icons";

export interface ComposerModel {
  id: string;
  name: string;
  description?: string;
  Logo?: TemplateRef<unknown> | null;
  logo?: string;
}

export interface ComposerApp {
  id: string;
  name: string;
  Logo?: TemplateRef<unknown> | null;
  logo?: string;
}

export interface ComposerApproval {
  id: string;
  label: string;
  description: string;
  Icon?: TemplateRef<unknown> | null;
  icon?: string;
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
  foot?: TemplateRef<unknown> | null;
  tray?: boolean;
  className?: string;
}

interface MenuRow {
  id: string;
  label: string;
  description?: string;
  icon?: TemplateRef<unknown> | null;
  logo?: string;
  checked?: boolean;
  tone?: string;
}

interface MenuSection {
  title?: string;
  rows: MenuRow[];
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
    icon: "hands",
  },
  {
    id: "auto",
    label: "Approve for me",
    description: "Only ask for potentially unsafe actions",
    icon: "approve",
  },
  {
    id: "full",
    label: "Full access",
    description: "Unrestricted access to the internet and all files on your computer",
    icon: "shield",
    tone: "alert",
  },
];

const ADD_SECTIONS: MenuSection[] = [
  {
    title: "Add",
    rows: [
      { id: "files", label: "Files and folders", logo: "attach" },
      { id: "claude", label: "Attach Claude", logo: "claude" },
      {
        id: "folder",
        label: "Work in a folder",
        description: "Choose a folder for this chat",
        logo: "folder",
      },
      {
        id: "goal",
        label: "Goal",
        description: "Set a goal to keep working toward",
        logo: "goal",
      },
      { id: "plan", label: "Plan mode", description: "Turn on plan mode", logo: "plan" },
      { id: "skill", label: "Record a skill", logo: "skill" },
      { id: "draw", label: "Draw", description: "Sketch a drawing", logo: "draw" },
    ],
  },
  {
    title: "Plugins",
    rows: [
      {
        id: "documents",
        label: "Documents",
        description: "Create and edit documents",
        logo: "doc-blue",
      },
      {
        id: "pdf",
        label: "PDF",
        description: "Read, create and verify PDFs",
        logo: "doc-red",
      },
    ],
  },
];

const DEFAULT_FOLDERS = ["Q3 Campaign", "Brand assets", "Hiring", "Research"];

const DEFAULT_APPS: ComposerApp[] = [
  { id: "gmail", name: "Gmail", logo: "gmail" },
  { id: "slack", name: "Slack", logo: "slack" },
  { id: "clickup", name: "ClickUp", logo: "clickup" },
];

const DEFAULT_MODELS: ComposerModel[] = [
  { id: "auto", name: "Auto", logo: "sparkle" },
  { id: "claude-fable-5-1", name: "Claude Fable 5.1", logo: "claude" },
  { id: "claude-opus-5-5", name: "Claude Opus 5.5", logo: "claude" },
  { id: "claude-sonnet-5-5", name: "Claude Sonnet 5.5", logo: "claude" },
  { id: "claude-haiku-5-5", name: "Claude Haiku 5.5", logo: "claude" },
  { id: "gpt-5", name: "GPT-5", logo: "openai" },
  { id: "gpt-5-mini", name: "GPT-5 mini", logo: "openai" },
  { id: "deepseek-v4", name: "DeepSeek V4", logo: "deepseek" },
  { id: "qwen-4-max", name: "Qwen 4 Max", logo: "qwen" },
  { id: "kimi-k3", name: "Kimi K3", logo: "kimi" },
  { id: "llama-5-405b", name: "Llama 5 405B", logo: "llama" },
  { id: "mistral-large-3", name: "Mistral Large 3", logo: "mistral" },
  { id: "glm-5", name: "GLM-5", logo: "glm" },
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

let nextMenu = 0;
let nextComposer = 0;

@Component({
  selector: "dz-ccc-menu",
  imports: [ComposerIcon, NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      class="ui-ccc__menu"
      [attr.data-open]="visible() ? 'true' : 'false'"
      [attr.data-placing]="placing() ? 'true' : 'false'"
      [attr.data-up]="place().up ? 'true' : 'false'"
      [attr.data-inline]="inline() ? 'true' : null"
      [attr.data-above]="wide() && place().up ? 'true' : null"
      [attr.style]="menuStyle()"
      [attr.inert]="visible() ? null : ''"
    >
      <div
        #panel
        class="ui-ccc__menu-panel"
        [attr.role]="role()"
        tabindex="-1"
        [attr.aria-label]="label()"
        [attr.aria-activedescendant]="id + '-' + active()"
        (keydown)="panelKey($event)"
        (pointerleave)="keyboard.set(false)"
        (scroll)="more()"
        [attr.data-more]="scrollable() ? 'true' : null"
      >
        <span
          class="ui-ccc__menu-fill"
          aria-hidden="true"
          [attr.data-glide]="glide().glide ? 'true' : 'false'"
          [attr.style]="fillStyle()"
        ></span>
        @if (head()) {
          <div class="ui-ccc__menu-head">
            <ng-container *ngTemplateOutlet="head()!" />
          </div>
        }
        @for (section of sections(); track $index; let si = $index) {
          <div class="ui-ccc__menu-section" role="group" [attr.aria-label]="section.title ?? null">
            @if (section.title) {
              <div class="ui-ccc__menu-title" aria-hidden="true">{{ section.title }}</div>
            }
            @for (row of section.rows; track row.id; let ri = $index) {
              <div
                [id]="id + '-' + rowIndex(si, ri)"
                [attr.role]="rowRole(row)"
                [attr.aria-selected]="role() === 'listbox' ? !!row.checked : null"
                [attr.aria-checked]="
                  role() === 'menu' && row.checked !== undefined ? row.checked : null
                "
                [attr.data-checked]="row.checked ? 'true' : null"
                [attr.data-tone]="row.tone ?? null"
                class="ui-ccc__option"
                (pointerenter)="activate(rowIndex(si, ri))"
                (click)="onPick.emit(row.id)"
              >
                <span class="ui-ccc__option-logo" aria-hidden="true">
                  @if (row.icon) {
                    <ng-container *ngTemplateOutlet="row.icon" />
                  } @else if (row.logo) {
                    <dz-ccc-icon [name]="row.logo" />
                  }
                </span>
                <span class="ui-ccc__option-text">
                  <span class="ui-ccc__option-name" [attr.title]="row.label" dir="auto">{{
                    row.label
                  }}</span>
                  @if (row.description) {
                    <span class="ui-ccc__option-desc" dir="auto">{{ row.description }}</span>
                  }
                </span>
                <span class="ui-ccc__option-check" aria-hidden="true">
                  <dz-ccc-icon name="check" />
                </span>
              </div>
            }
          </div>
        }
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComposerMenu {
  private readonly panelRef = viewChild<ElementRef<HTMLElement>>("panel");
  protected readonly id = `dz-ccc-menu-${nextMenu++}`;

  readonly open = input(false);
  readonly role = input("listbox");
  readonly label = input("");
  readonly head = input<TemplateRef<unknown> | null>(null);
  readonly sections = input<MenuSection[]>([]);
  readonly anchor = input<HTMLElement | ElementRef<HTMLElement> | null>(null);
  readonly container = input<HTMLElement | null>(null);
  readonly align = input<"start" | "end">("end");
  readonly width = input(260);
  readonly wide = input(false);
  readonly inline = input(false);

  readonly onPick = output<string>();
  readonly onClose = output<boolean>();

  readonly active = signal(0);
  readonly keyboard = signal(false);
  readonly visible = signal(false);
  readonly fresh = signal(true);
  readonly placing = signal(false);
  readonly scrollable = signal(false);
  readonly glide = signal({ y: 0, h: 0, glide: false });
  readonly place = signal({
    top: 0,
    left: 0,
    width: 260,
    up: true,
    fromTop: 0,
    fromLeft: 0,
    fromRadius: 0,
  });

  protected readonly rows = computed(() => this.sections().flatMap((section) => section.rows));
  protected readonly menuStyle = computed(() => {
    const place = this.place();
    const display = this.fresh() ? "display: none; " : "";
    return `${display}top: ${place.top}px; left: ${place.left}px; width: ${place.width}px; --from-top: ${place.fromTop}px; --from-left: ${place.fromLeft}px; --from-bottom: ${place.up ? "0px" : `calc(100% - ${place.fromRadius * 2}px)`}; --from-radius: ${place.fromRadius}px;`;
  });
  protected readonly fillStyle = computed(() => {
    const glide = this.glide();
    return `transform: translateY(${glide.y}px); height: ${glide.h}px; opacity: ${this.keyboard() ? 1 : 0};`;
  });

  constructor() {
    effect((onCleanup) => {
      if (!this.open()) {
        this.visible.set(false);
        const timer = setTimeout(() => this.fresh.set(true), 320);
        onCleanup(() => clearTimeout(timer));
        return;
      }
      if (this.fresh()) {
        this.fresh.set(false);
        return;
      }
      this.placing.set(true);
      const checked = this.rows().findIndex((row) => row.checked);
      this.active.set(Math.max(0, checked));
      this.keyboard.set(false);
    });

    afterRenderEffect((onCleanup) => {
      if (!this.open() || this.fresh()) return;
      this.placeMenu();
      this.placing.set(false);
      const panel = this.panelRef()?.nativeElement;
      if (panel) {
        panel.focus({ preventScroll: true });
        if (panel.matches(":focus-visible")) this.keyboard.set(true);
        this.more();
      }
      const row = [...(panel?.querySelectorAll<HTMLElement>(".ui-ccc__option") ?? [])][
        this.active()
      ];
      if (row) {
        this.glide.set({
          y: row.offsetTop,
          h: row.offsetHeight,
          glide: this.visible() && this.keyboard(),
        });
        if (panel) {
          if (row.offsetTop < panel.scrollTop) panel.scrollTop = row.offsetTop - 4;
          else if (row.offsetTop + row.offsetHeight > panel.scrollTop + panel.clientHeight) {
            panel.scrollTop = row.offsetTop + row.offsetHeight - panel.clientHeight + 4;
          }
        }
      }
      this.visible.set(true);
      if (!this.open()) return;
      const close = (event: PointerEvent): void => {
        const target = event.target as Node;
        if (!panel?.contains(target) && !this.anchorElement()?.contains(target))
          this.onClose.emit(false);
      };
      document.addEventListener("pointerdown", close);
      onCleanup(() => document.removeEventListener("pointerdown", close));
    });
  }

  protected rowRole(row: MenuRow): string {
    if (this.role() === "listbox") return "option";
    return row.checked === undefined ? "menuitem" : "menuitemcheckbox";
  }
  protected rowIndex(sectionIndex: number, rowIndex: number): number {
    let index = rowIndex;
    for (let at = 0; at < sectionIndex; at += 1) index += this.sections()[at]!.rows.length;
    return index;
  }
  protected activate(index: number): void {
    this.active.set(index);
    this.keyboard.set(true);
  }
  protected more(): void {
    const panel = this.panelRef()?.nativeElement;
    if (panel) this.scrollable.set(panel.scrollTop + panel.clientHeight < panel.scrollHeight - 2);
  }
  private anchorElement(): HTMLElement | null {
    const anchor = this.anchor();
    return anchor instanceof ElementRef ? anchor.nativeElement : anchor;
  }
  protected panelKey(event: KeyboardEvent): void {
    const panel = this.panelRef()?.nativeElement;
    const onPanel = event.target === panel;
    const headAction = panel?.querySelector<HTMLElement>(".ui-ccc__menu-head :is(a, button)");
    if (event.key === "Tab" && headAction && onPanel !== event.shiftKey) {
      event.preventDefault();
      (onPanel ? headAction : panel)?.focus({ preventScroll: true });
      return;
    }
    if (!onPanel && event.key !== "Tab" && event.key !== "Escape") return;
    const last = this.rows().length - 1;
    const moves: Record<string, number> = {
      ArrowDown: Math.min(last, this.active() + 1),
      ArrowUp: Math.max(0, this.active() - 1),
      Home: 0,
      End: last,
    };
    if (event.key in moves) {
      event.preventDefault();
      this.active.set(moves[event.key]!);
      this.keyboard.set(true);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const row = this.rows()[this.active()];
      if (row) this.onPick.emit(row.id);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      this.onClose.emit(true);
    } else if (event.key === "Tab") {
      this.anchorElement()?.focus({ preventScroll: true });
      this.onClose.emit(false);
    }
  }
  private placeMenu(): void {
    const anchor = this.anchorElement();
    const container = this.container();
    const panel = this.panelRef()?.nativeElement;
    if (!anchor || !container || !panel) return;
    const anchorRect = anchor.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    const clip = clipOf(container);
    const scale = containerRect.width / (container.offsetWidth || containerRect.width) || 1;
    const ideal = Math.min(
      this.wide() ? container.offsetWidth : this.width(),
      (clip.right - clip.left) / scale - 16,
    );
    panel.style.width = `${ideal}px`;
    panel.style.maxHeight = "";
    const widthScaled = ideal * scale;
    const heightScaled = panel.offsetHeight * scale;
    const gap = 8 * scale;
    const extra = this.wide() ? -6 * scale : 0;
    const edge = 8 * scale;
    const base = this.wide() ? containerRect : anchorRect;
    const spaceUp = base.top + extra - (clip.top + edge);
    const spaceDown = clip.bottom - edge - (base.bottom + gap);
    const up = this.wide()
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
      this.wide()
        ? containerRect.left
        : this.align() === "start"
          ? anchorRect.left
          : anchorRect.right - widthScaled,
      clip.left + edge,
      clip.right - edge - height === 0 ? clip.right - edge : clip.right - edge - widthScaled,
    );
    const fromLeft = clamp(anchorRect.left - left, 0, widthScaled - 1) / scale;
    const fromTop = (up ? clamp(height - anchorRect.height, 0, height - 1) : 0) / scale;
    panel.style.maxHeight = `${height / scale}px`;
    this.place.set({
      top: (top - containerRect.top) / scale,
      left: (left - containerRect.left) / scale,
      width: ideal,
      up,
      fromTop,
      fromLeft,
      fromRadius: 6,
    });
  }
}

@Component({
  selector: "dz-chat-composer",
  imports: [ComposerMenu, ComposerIcon, NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div #container [attr.class]="rootClass()" [attr.data-tray]="tray() ? null : 'off'">
      <section
        class="ui-ccc__body"
        [attr.data-recording]="recording() ? 'true' : 'false'"
        [attr.style]="'--ui-ccc-lines: ' + lines()"
        aria-label="Message composer"
        (keydown)="bodyKey($event)"
      >
        <div class="ui-ccc__write" (pointerdown)="writePointer($event)">
          <div class="ui-ccc__field">
            <textarea
              #text
              class="ui-ccc__message"
              [value]="draft()"
              [attr.placeholder]="placeholder()"
              aria-label="Message"
              spellcheck="false"
              [attr.readonly]="recording() ? true : null"
              dir="auto"
              (input)="draft.set($any($event.target).value)"
              (keydown)="textKey($event)"
            ></textarea>
            <div #mirror class="ui-ccc__draft" aria-hidden="true" dir="auto">
              {{ draft() }}
              @if (draft() && heard() && !draft().match(/s$/)) {
                {{ " " }}
              }
              <span class="ui-ccc__heard">{{ heard() }}</span>
            </div>
          </div>
          <div class="ui-ccc__tools">
            <div class="ui-ccc__group">
              <button
                #addAnchor
                type="button"
                class="ui-ccc__icon-btn"
                aria-label="Add"
                aria-haspopup="menu"
                [attr.aria-expanded]="menu() === 'add'"
                (click)="toggleMenu('add')"
                (keydown)="menuArrow('add', $event)"
              >
                <dz-ccc-icon name="add" />
              </button>
              <button
                #approvalAnchor
                type="button"
                class="ui-ccc__approval"
                [attr.data-tone]="approvalKind().tone ?? null"
                aria-haspopup="listbox"
                [attr.aria-expanded]="menu() === 'approval'"
                (click)="toggleMenu('approval')"
                (keydown)="menuArrow('approval', $event)"
              >
                <span
                  class="ui-ccc__approval-face"
                  [attr.data-morph]="approvalMorph() ? 'true' : null"
                >
                  <span class="ui-ccc__approval-icon" aria-hidden="true">
                    <dz-ccc-icon [name]="approvalKind().icon ?? 'approve'" />
                  </span>
                  <span class="ui-ccc__approval-text">{{ approvalKind().label }}</span>
                </span>
              </button>
            </div>
            <div class="ui-ccc__swap">
              <div class="ui-ccc__group ui-ccc__group--end" [attr.inert]="recording() ? '' : null">
                @if (model(); as current) {
                  <button
                    #modelAnchor
                    type="button"
                    class="ui-ccc__model"
                    aria-haspopup="listbox"
                    [attr.aria-expanded]="menu() === 'model'"
                    [attr.aria-label]="'Model: ' + current.name"
                    (click)="toggleMenu('model')"
                    (keydown)="menuArrow('model', $event)"
                  >
                    <span
                      class="ui-ccc__model-face"
                      [attr.data-morph]="modelMorph() ? 'true' : null"
                    >
                      @if (current.Logo || current.logo) {
                        @if (current.id !== "auto") {
                          <span class="ui-ccc__model-logo" aria-hidden="true">
                            @if (current.Logo) {
                              <ng-container *ngTemplateOutlet="current.Logo" />
                            } @else if (current.logo) {
                              <dz-ccc-icon [name]="current.logo" />
                            }
                          </span>
                        }
                      }
                      <span class="ui-ccc__model-name" [attr.title]="current.name" dir="auto">{{
                        current.name
                      }}</span>
                    </span>
                    <span class="ui-ccc__chevron" aria-hidden="true"
                      ><dz-ccc-icon name="chevron"
                    /></span>
                  </button>
                }
                <button
                  type="button"
                  class="ui-ccc__icon-btn"
                  aria-label="Voice input"
                  (click)="startRecording()"
                >
                  <dz-ccc-icon name="mic" />
                </button>
                <button
                  type="button"
                  class="ui-ccc__send"
                  aria-label="Send message"
                  [disabled]="!hasText()"
                  (click)="send()"
                >
                  <dz-ccc-icon name="send" />
                </button>
              </div>
              <div
                class="ui-ccc__group ui-ccc__group--end ui-ccc__group--voice"
                [attr.inert]="recording() ? null : ''"
              >
                <span class="ui-ccc__trace" aria-hidden="true">
                  @for (level of levels(); track $index) {
                    <span [style.height.px]="level * 16 < 2 ? 2 : level * 16"></span>
                  }
                </span>
                <button
                  type="button"
                  class="ui-ccc__button"
                  aria-label="Discard recording"
                  (click)="stopRecording(false)"
                >
                  <dz-ccc-icon name="discard" />
                </button>
                <button
                  type="button"
                  class="ui-ccc__send"
                  aria-label="Use recording"
                  (click)="stopRecording(true)"
                >
                  <dz-ccc-icon name="check" />
                </button>
              </div>
            </div>
          </div>
        </div>
        @if (tray()) {
          @if (foot()) {
            <div class="ui-ccc__foot" data-custom>
              <ng-container *ngTemplateOutlet="foot()!" />
            </div>
          } @else {
            <div class="ui-ccc__foot">
              @if (folders().length > 0) {
                <button
                  #folderAnchor
                  type="button"
                  class="ui-ccc__row ui-ccc__row--folder"
                  aria-haspopup="listbox"
                  [attr.aria-expanded]="menu() === 'folder'"
                  (click)="toggleMenu('folder')"
                  (keydown)="menuArrow('folder', $event)"
                >
                  <span class="ui-ccc__folder" aria-hidden="true"
                    ><dz-ccc-icon name="folder-mark"
                  /></span>
                  <span
                    class="ui-ccc__row-label"
                    [attr.title]="currentFolder() ?? undefined"
                    dir="auto"
                    >{{ currentFolder() ?? "Work in a folder" }}</span
                  >
                </button>
              }
              @if (apps().length > 0) {
                <button
                  #appsAnchor
                  type="button"
                  class="ui-ccc__row ui-ccc__row--apps"
                  aria-haspopup="menu"
                  [attr.aria-expanded]="menu() === 'apps'"
                  (click)="toggleMenu('apps')"
                  (keydown)="menuArrow('apps', $event)"
                >
                  Connect apps
                  <span class="ui-ccc__logos" aria-hidden="true">
                    @for (app of firstApps(); track app.id) {
                      <span class="ui-ccc__logo">
                        @if (app.Logo) {
                          <ng-container *ngTemplateOutlet="app.Logo" />
                        } @else if (app.logo) {
                          <dz-ccc-icon [name]="app.logo" />
                        }
                      </span>
                    }
                  </span>
                </button>
              }
            </div>
          }
        }

        <dz-ccc-menu
          [open]="menu() === 'add'"
          role="menu"
          label="Add to the chat"
          [inline]="true"
          [wide]="true"
          [sections]="addSections()"
          [anchor]="addAnchorEl()"
          [container]="containerRef()"
          (onPick)="pickAdd($event)"
          (onClose)="closeMenu(addAnchorEl(), $event)"
        />
        <dz-ccc-menu
          [open]="menu() === 'approval'"
          label="How should actions be approved?"
          [head]="approvalHead"
          [width]="468"
          align="start"
          [sections]="approvalSections()"
          [anchor]="approvalAnchorEl()"
          [container]="containerRef()"
          (onPick)="pickApproval($event)"
          (onClose)="closeMenu(approvalAnchorEl(), $event)"
        />
        @if (model()) {
          <dz-ccc-menu
            [open]="menu() === 'model'"
            label="Select a model"
            [sections]="modelSections()"
            [anchor]="modelAnchorEl()"
            [container]="containerRef()"
            (onPick)="pickModel($event)"
            (onClose)="closeMenu(modelAnchorEl(), $event)"
          />
        }
        @if (tray() && !foot() && folders().length > 0) {
          <dz-ccc-menu
            [open]="menu() === 'folder'"
            label="Work in a folder"
            align="start"
            [sections]="folderSections()"
            [anchor]="folderAnchorEl()"
            [container]="containerRef()"
            (onPick)="selectFolder($event)"
            (onClose)="closeMenu(folderAnchorEl(), $event)"
          />
        }
        @if ((!tray() || !foot()) && apps().length > 0) {
          <dz-ccc-menu
            [open]="menu() === 'apps'"
            role="menu"
            label="Apps"
            [align]="tray() ? 'end' : 'start'"
            [sections]="appSections()"
            [anchor]="tray() ? appsAnchorEl() : addAnchorEl()"
            [container]="containerRef()"
            (onPick)="toggleApp($event)"
            (onClose)="closeMenu(tray() ? appsAnchorEl() : addAnchorEl(), $event)"
          />
        }
      </section>
      <p class="ui-ccc__sr-only" aria-live="polite">{{ announce() }}</p>
    </div>

    <ng-template #approvalHead>
      <span>How should actions be approved?</span>
      <button type="button" class="ui-ccc__menu-link" (click)="onLearnMore.emit()">
        Learn more
      </button>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatComposer {
  private readonly containerElement = viewChild<ElementRef<HTMLElement>>("container");
  private lastModelWidth = 0;
  private readonly textRef = viewChild<ElementRef<HTMLElement>>("text");
  private readonly mirrorRef = viewChild<ElementRef<HTMLElement>>("mirror");
  private readonly addAnchorEl = viewChild<ElementRef<HTMLElement>>("addAnchor");
  private readonly approvalAnchorEl = viewChild<ElementRef<HTMLElement>>("approvalAnchor");
  private readonly modelAnchorEl = viewChild<ElementRef<HTMLElement>>("modelAnchor");
  private readonly folderAnchorEl = viewChild<ElementRef<HTMLElement>>("folderAnchor");
  private readonly appsAnchorEl = viewChild<ElementRef<HTMLElement>>("appsAnchor");

  readonly placeholder = input("Start by typing...");
  readonly models = input<ComposerModel[]>(DEFAULT_MODELS);
  readonly dictation = input("Draft a short update for the team about this week's progress");
  readonly approval = input("ask");
  readonly folders = input<string[]>(DEFAULT_FOLDERS);
  readonly folder = input<string | null>();
  readonly apps = input<ComposerApp[]>(DEFAULT_APPS);
  readonly connectedApps = input<string[]>(["gmail"]);
  readonly foot = input<TemplateRef<unknown> | null>(null);
  readonly tray = input(true);
  readonly className = input("");

  readonly onSend = output<{ text: string; meta: { model: string } }>();
  readonly onModelChange = output<ComposerModel>();
  readonly onAttach = output<string>();
  readonly onApprovalChange = output<string>();
  readonly onLearnMore = output<void>();
  readonly onFolderChange = output<string>();
  readonly onAppsChange = output<string[]>();

  readonly approvalMode = signal<string | null>(null);
  readonly plan = signal(false);
  readonly draft = signal("");
  readonly folderOverride = signal<string | null | undefined>(undefined);
  readonly connectedOverride = signal<string[] | null>(null);
  readonly model = signal<ComposerModel | null>(null);
  readonly menu = signal<string | null>(null);
  readonly recording = signal(false);
  readonly heard = signal("");
  readonly levels = signal<number[]>(emptyLevels());
  readonly announce = signal("");
  readonly lines = signal(MIN_LINES);
  readonly approvalMorph = signal(false);
  readonly modelMorph = signal(false);

  protected readonly rootClass = computed(() => cn("ui-ccc", this.className()));
  protected readonly approvalKind = computed<ComposerApproval>(() => {
    const id = this.approvalMode() ?? this.approval();
    return DEFAULT_APPROVALS.find((entry) => entry.id === id) ?? DEFAULT_APPROVALS[0]!;
  });
  protected readonly currentFolder = computed<string | null>(() =>
    this.folderOverride() !== undefined ? this.folderOverride()! : (this.folder() ?? null),
  );
  protected readonly connected = computed<string[]>(
    () => this.connectedOverride() ?? this.connectedApps(),
  );
  protected readonly hasText = computed(() => this.draft().trim().length > 0);
  protected readonly firstApps = computed(() => this.apps().slice(0, 3));
  protected readonly containerRef = computed(() => this.containerElement()?.nativeElement ?? null);

  protected readonly addSections = computed<MenuSection[]>(() => {
    const connected = this.connected();
    const tray = this.tray();
    const apps = this.apps();
    const plan = this.plan();
    return ADD_SECTIONS.map((section) => ({
      title: section.title,
      rows: section.rows.flatMap((row): MenuRow[] => {
        if (!tray && row.id === "folder") {
          if (!apps.length) return [];
          return [
            {
              id: "apps",
              label: "Connect apps",
              description: connected.length ? `${connected.length} connected` : undefined,
              icon: apps[0]!.Logo,
              logo: apps[0]!.logo,
            },
          ];
        }
        return [
          {
            id: row.id,
            label: row.label,
            description: row.id === "plan" && plan ? "Turn off plan mode" : row.description,
            logo: row.logo,
            checked: row.id === "plan" ? plan : undefined,
          },
        ];
      }),
    }));
  });

  protected readonly approvalSections = computed<MenuSection[]>(() => [
    {
      rows: DEFAULT_APPROVALS.map((entry) => ({
        id: entry.id,
        label: entry.label,
        description: entry.description,
        icon: entry.Icon,
        logo: entry.icon,
        tone: entry.tone,
        checked: entry.id === this.approvalKind().id,
      })),
    },
  ]);

  protected readonly modelSections = computed<MenuSection[]>(() => [
    {
      rows: this.models().map((entry) => ({
        id: entry.id,
        label: entry.name,
        description: entry.description,
        icon: entry.Logo,
        logo: entry.logo,
        checked: entry.id === this.model()?.id,
      })),
    },
  ]);

  protected readonly folderSections = computed<MenuSection[]>(() => [
    {
      title: "Work in a folder",
      rows: this.folders().map((entry) => ({
        id: entry,
        label: entry,
        logo: "folder",
        checked: entry === this.currentFolder(),
      })),
    },
  ]);

  protected readonly appSections = computed<MenuSection[]>(() => [
    {
      title: "Apps",
      rows: this.apps().map((app) => ({
        id: app.id,
        label: app.name,
        icon: app.Logo,
        logo: app.logo,
        checked: this.connected().includes(app.id),
      })),
    },
  ]);

  constructor() {
    effect(() => {
      if (this.model()) return;
      this.model.set(this.models()[0] ?? null);
    });
    effect(() => {
      if (this.approvalMode() !== null) return;
      this.approvalMode.set(this.approval());
    });
    effect(() => {
      if (this.folderOverride() !== undefined) return;
      this.folderOverride.set(this.folder() ?? null);
    });
    effect(() => {
      if (this.connectedOverride() !== null) return;
      this.connectedOverride.set(this.connectedApps());
    });

    effect((onCleanup) => {
      if (!this.recording()) return;
      const words = this.dictation().split(/\s+/).filter(Boolean);
      let at = 0;
      const type = window.setInterval(() => {
        at = Math.min(words.length, at + 1);
        this.heard.set(words.slice(0, at).join(" "));
      }, 320);
      const wave = window.setInterval(() => {
        this.levels.update((current) => [
          ...current.slice(1),
          at < words.length && Math.random() > 0.3 ? 0.3 + Math.random() * 0.7 : 0,
        ]);
      }, 120);
      onCleanup(() => {
        window.clearInterval(type);
        window.clearInterval(wave);
      });
    });

    afterRenderEffect(() => {
      const mirror = this.mirrorRef()?.nativeElement;
      if (!mirror) return;
      const saved = mirror.style.height;
      mirror.style.height = "0px";
      const next = mirror.scrollHeight;
      mirror.style.height = saved;
      const lineHeight = Number.parseFloat(getComputedStyle(mirror).lineHeight) || 1;
      this.lines.set(Math.min(MAX_LINES, Math.max(MIN_LINES, Math.round(next / lineHeight))));
    });

    effect(() => {
      const face = this.modelAnchorEl()?.nativeElement;
      const previous = this.lastModelWidth;
      if (!face) return;
      const width = face.offsetWidth;
      this.lastModelWidth = width;
      if (!this.modelMorph() || !this.model() || !previous) return;
      if (Math.abs(previous - width) < 0.5) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      face.animate([{ width: `${previous}px` }, { width: `${width}px` }], {
        duration: 460,
        easing: "cubic-bezier(0.25, 1, 0.5, 1)",
      });
    });
  }

  protected toggleMenu(next: string): void {
    this.menu.update((current) => (current === next ? null : next));
  }
  protected menuArrow(which: string, event: KeyboardEvent): void {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      this.menu.set(which);
    }
  }
  protected closeMenu(
    anchor: HTMLElement | ElementRef<HTMLElement> | null | undefined,
    focusAnchor: boolean,
  ): void {
    this.menu.set(null);
    const element = anchor instanceof ElementRef ? anchor.nativeElement : anchor;
    if (focusAnchor) element?.focus();
  }
  protected selectFolder(next: string): void {
    const nextFolder = this.currentFolder() === next ? null : next;
    this.folderOverride.set(nextFolder);
    this.menu.set(null);
    this.announce.set(nextFolder ? `Working in ${nextFolder}.` : "No folder selected.");
    this.onFolderChange.emit(nextFolder as string);
    this.folderAnchorEl()?.nativeElement.focus();
  }
  protected toggleApp(id: string): void {
    const current = this.connected();
    const adding = !current.includes(id);
    const next = adding ? [...current, id] : current.filter((entry) => entry !== id);
    this.connectedOverride.set(next);
    this.menu.set(null);
    const app = this.apps().find((entry) => entry.id === id);
    this.announce.set(`${app?.name ?? id} ${adding ? "connected" : "disconnected"}.`);
    this.onAppsChange.emit(next);
    (this.tray() ? this.appsAnchorEl() : this.addAnchorEl())?.nativeElement.focus();
  }
  protected pickApproval(id: string): void {
    if (id !== this.approvalKind().id) this.approvalMorph.set(true);
    this.approvalMode.set(id);
    this.menu.set(null);
    this.announce.set(`${DEFAULT_APPROVALS.find((entry) => entry.id === id)?.label} selected.`);
    this.onApprovalChange.emit(id);
    this.approvalAnchorEl()?.nativeElement.focus();
  }
  protected pickAdd(id: string): void {
    if (id === "apps") {
      this.menu.set("apps");
      return;
    }
    this.menu.set(null);
    if (id === "plan") {
      this.announce.set(this.plan() ? "Plan mode off." : "Plan mode on.");
      this.plan.update((value) => !value);
    }
    this.onAttach.emit(id);
    if (id === "folder" && this.folders().length > 0 && !this.foot()) this.menu.set("folder");
    this.addAnchorEl()?.nativeElement.focus();
  }
  protected pickModel(id: string): void {
    const next = this.models().find((entry) => entry.id === id) ?? this.model();
    if (!next) return;
    if (next.id !== this.model()?.id) this.modelMorph.set(true);
    this.model.set(next);
    this.menu.set(null);
    this.announce.set(`${next.name} selected.`);
    this.onModelChange.emit(next);
    this.modelAnchorEl()?.nativeElement.focus();
  }
  protected startRecording(): void {
    this.menu.set(null);
    this.heard.set("");
    this.levels.set(emptyLevels());
    this.recording.set(true);
    this.announce.set("Recording. Press Escape to discard.");
  }
  protected stopRecording(keep: boolean): void {
    this.recording.set(false);
    if (keep && this.heard()) {
      this.draft.update((current) =>
        current.trim() ? `${current.trimEnd()} ${this.heard()}` : this.heard(),
      );
      this.announce.set("Recording added to your message.");
    } else {
      this.announce.set("Recording discarded.");
    }
    this.heard.set("");
    this.textRef()?.nativeElement.focus();
  }
  protected send(): void {
    if (!this.hasText()) return;
    this.onSend.emit({ text: this.draft().trim(), meta: { model: this.model()?.id ?? "" } });
    this.draft.set("");
    this.announce.set("Message sent.");
    this.textRef()?.nativeElement.focus();
  }
  protected textKey(event: KeyboardEvent): void {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      this.send();
    }
  }
  protected bodyKey(event: KeyboardEvent): void {
    if (event.key === "Escape" && this.recording()) {
      event.preventDefault();
      this.stopRecording(false);
    }
  }
  protected writePointer(event: PointerEvent): void {
    if ((event.target as HTMLElement).closest("button, textarea, input")) return;
    event.preventDefault();
    this.textRef()?.nativeElement.focus();
  }
}
