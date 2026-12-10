import {
  ChangeDetectionStrategy,
  Component,
  InjectionToken,
  Injectable,
  TemplateRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
  ElementRef,
} from "@angular/core";
import type { AfterViewInit } from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { Button as UiButton } from "@ui-sdk/angular/button";
import {
  Tooltip as UiTooltip,
  TooltipContent as UiTooltipContent,
  TooltipTrigger as UiTooltipTrigger,
} from "@ui-sdk/angular/tooltip";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/sidebar/sidebar.css";

export type SidebarSide = "left" | "right";
export type SidebarCollapsible = "none" | "offcanvas" | "icon";
export type SidebarState = "expanded" | "collapsed";

export interface SidebarContextValue {
  state: SidebarState;
  open: boolean;
  setOpen: (open: boolean | ((value: boolean) => boolean)) => void;
  openMobile: boolean;
  setOpenMobile: (open: boolean) => void;
  isMobile: boolean;
  toggleSidebar: () => void;
  collapsible: SidebarCollapsible;
  side: SidebarSide;
}

@Injectable()
export class SidebarContextService {
  readonly uncontrolledOpen = signal<boolean | undefined>(undefined);
  readonly openMobile = signal(false);
  readonly isMobile = signal(false);
  readonly onOpenChange = signal<((open: boolean) => void) | undefined>(undefined);

  /** Set by the provider so the service can read its live inputs. */
  openInputFn: () => boolean | undefined = () => undefined;
  defaultOpenFn: () => boolean = () => true;
  collapsibleFn: () => SidebarCollapsible = () => "offcanvas";
  sideFn: () => SidebarSide = () => "left";

  readonly open = computed(
    () => this.openInputFn() ?? this.uncontrolledOpen() ?? this.defaultOpenFn(),
  );
  readonly state = computed<SidebarState>(() => (this.open() ? "expanded" : "collapsed"));
  readonly resolvedCollapsible = computed(() => this.collapsibleFn());
  readonly resolvedSide = computed(() => this.sideFn());

  readonly context = computed<SidebarContextValue>(() => ({
    state: this.state(),
    open: this.open(),
    setOpen: (next) => this.setOpen(next),
    openMobile: this.openMobile(),
    setOpenMobile: (open) => this.openMobile.set(open),
    isMobile: this.isMobile(),
    toggleSidebar: () => this.toggle(),
    collapsible: this.resolvedCollapsible(),
    side: this.resolvedSide(),
  }));

  setOpen(next: boolean | ((value: boolean) => boolean)): void {
    const resolved = typeof next === "function" ? next(this.open()) : next;
    if (this.openInputFn() === undefined) this.uncontrolledOpen.set(resolved);
    this.onOpenChange()?.(resolved);
  }

  setOpenMobile(open: boolean): void {
    this.openMobile.set(open);
  }

  toggle(): void {
    if (this.isMobile()) this.openMobile.update((value) => !value);
    else this.setOpen((value) => !value);
  }
}

export const SIDEBAR_CONTEXT = new InjectionToken<SidebarContextService>("dz-sidebar-context");

function requireSidebar(): SidebarContextService {
  const context = inject(SIDEBAR_CONTEXT, { optional: true });
  if (!context) throw new Error("useSidebar must be used within a SidebarProvider.");
  return context;
}

/** Reads the sidebar's open state and controls. Throws outside `SidebarProvider`. */
export function useSidebar(): SidebarContextValue {
  const context = requireSidebar();
  return {
    get state() {
      return context.state();
    },
    get open() {
      return context.open();
    },
    setOpen: (next) => context.setOpen(next),
    get openMobile() {
      return context.openMobile();
    },
    setOpenMobile: (open) => context.openMobile.set(open),
    get isMobile() {
      return context.isMobile();
    },
    toggleSidebar: () => context.toggle(),
    get collapsible() {
      return context.resolvedCollapsible();
    },
    get side() {
      return context.resolvedSide();
    },
  };
}

export interface SidebarProviderProps {
  /** Whether the sidebar starts open, when uncontrolled. */
  defaultOpen?: boolean;
  /** Controls the sidebar's open state. */
  open?: boolean;
  /** Runs when the sidebar wants to open or close. */
  onOpenChange?: (open: boolean) => void;
  /** How the sidebar collapses. */
  collapsible?: SidebarCollapsible;
  /** Edge the sidebar sits on. */
  side?: SidebarSide;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sidebar-provider",
  providers: [
    SidebarContextService,
    { provide: SIDEBAR_CONTEXT, useExisting: SidebarContextService },
  ],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      [attr.class]="rootClass()"
      [attr.data-state]="state()"
      [attr.data-side]="side()"
      [attr.data-collapsible]="collapsible()"
    >
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarProvider {
  private readonly context = inject(SIDEBAR_CONTEXT);

  readonly defaultOpen = input(true);
  readonly open = input<boolean>();
  readonly onOpenChange = output<boolean>();
  readonly collapsible = input<SidebarCollapsible>("offcanvas");
  readonly side = input<SidebarSide>("left");
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sidebar__provider", this.className()),
  );
  protected readonly state = this.context.state;

  constructor() {
    const context = this.context;
    context.openInputFn = () => this.open();
    context.defaultOpenFn = () => this.defaultOpen();
    context.collapsibleFn = () => this.collapsible();
    context.sideFn = () => this.side();
    context.onOpenChange.set((open) => this.onOpenChange.emit(open));

    effect((onCleanup) => {
      if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
      const query = window.matchMedia("(max-width: 767px)");
      const update = () => context.isMobile.set(query.matches);
      update();
      query.addEventListener?.("change", update);
      onCleanup(() => query.removeEventListener?.("change", update));
    });

    effect((onCleanup) => {
      if (typeof window === "undefined") return;
      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key.toLowerCase() === "b" && (event.metaKey || event.ctrlKey)) {
          event.preventDefault();
          context.toggle();
        }
      };
      window.addEventListener("keydown", handleKeyDown);
      onCleanup(() => window.removeEventListener("keydown", handleKeyDown));
    });
  }
}

export interface SidebarProps {
  /** Edge the sidebar sits on; defaults to the provider's. */
  side?: SidebarSide;
  /** How the sidebar collapses; defaults to the provider's. */
  collapsible?: SidebarCollapsible;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sidebar",
  styles: [
    ":where(:host) { display: contents; }",
    ".ui-sidebar__overlay { position: fixed; inset: 0; z-index: 40; }",
  ],
  template: `
    @if (context.isMobile()) {
      @if (context.openMobile()) {
        <div
          [attr.class]="unstyled() ? null : 'ui-sidebar__overlay'"
          (click)="context.setOpenMobile(false)"
        ></div>
      }
      <aside
        [attr.class]="mobileClass()"
        aria-label="Sidebar"
        [attr.hidden]="context.openMobile() ? null : ''"
      >
        <ng-content />
      </aside>
    } @else {
      <aside
        [attr.class]="rootClass()"
        [attr.data-state]="context.state()"
        [attr.data-side]="resolvedSide()"
        [attr.data-collapsible]="resolvedCollapsible()"
      >
        <ng-content />
      </aside>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Sidebar {
  protected readonly context = requireSidebar();

  readonly side = input<SidebarSide>();
  readonly collapsible = input<SidebarCollapsible>();
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly resolvedSide = computed(() => this.side() ?? this.context.resolvedSide());
  protected readonly resolvedCollapsible = computed(
    () => this.collapsible() ?? this.context.resolvedCollapsible(),
  );
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sidebar", this.className()),
  );
  protected readonly mobileClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sidebar", "ui-sidebar--mobile", this.className()),
  );
}

export interface SidebarTriggerProps {
  /** Accessible name; defaults to "Toggle sidebar". */
  "aria-label"?: string;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sidebar-trigger",
  imports: [UiButton],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <button
      #button
      uiButton
      type="button"
      data-sidebar="trigger"
      [attr.class]="rootClass()"
      [attr.aria-label]="ariaLabel() ?? 'Toggle sidebar'"
      (click)="context.toggle()"
    >
      <ng-content />
      @if (showIcon()) {
        <svg
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden="true"
        >
          <rect x="2" y="2.5" width="12" height="11" rx="1.5" />
          <path d="M6 2.5v11" />
        </svg>
      }
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarTrigger implements AfterViewInit {
  protected readonly context = requireSidebar();
  private readonly button = viewChild.required<ElementRef<HTMLButtonElement>>("button");
  protected readonly showIcon = signal(false);

  readonly ariaLabel = input<string>(undefined, { alias: "aria-label" });
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sidebar__trigger", this.className()),
  );

  ngAfterViewInit(): void {
    this.showIcon.set(this.button().nativeElement.childNodes.length === 0);
  }
}

export interface SidebarRailProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sidebar-rail",
  imports: [UiButton],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <button
      uiButton
      type="button"
      tabindex="-1"
      data-sidebar="rail"
      aria-label="Toggle sidebar"
      title="Toggle sidebar"
      [attr.class]="rootClass()"
      (click)="context.toggle()"
    ></button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarRail {
  protected readonly context = requireSidebar();
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sidebar__rail", this.className()),
  );
}

export interface SidebarInsetProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sidebar-inset",
  styles: [":where(:host) { display: contents; }"],
  template: `<main [attr.class]="rootClass()"><ng-content /></main>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarInset {
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sidebar__inset", this.className()),
  );
}

export interface SidebarInputProps {
  placeholder?: string;
  value?: string;
  disabled?: boolean;
  type?: string;
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sidebar-input",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <input
      [attr.class]="rootClass()"
      [attr.type]="type() ?? 'text'"
      [placeholder]="placeholder()"
      [value]="value()"
      [disabled]="disabled()"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarInput {
  readonly placeholder = input<string>();
  readonly value = input<string>();
  readonly disabled = input(false);
  readonly type = input<string>();
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sidebar__input", this.className()),
  );
}

export interface SidebarHeaderProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sidebar-header",
  styles: [":where(:host) { display: contents; }"],
  template: `<div [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarHeader {
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sidebar__header", this.className()),
  );
}

export interface SidebarFooterProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sidebar-footer",
  styles: [":where(:host) { display: contents; }"],
  template: `<div [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarFooter {
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sidebar__footer", this.className()),
  );
}

export interface SidebarSeparatorProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sidebar-separator",
  styles: [":where(:host) { display: contents; }"],
  template: `<div role="separator" aria-hidden="true" [attr.class]="rootClass()"></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarSeparator {
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sidebar__separator", this.className()),
  );
}

export interface SidebarContentProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sidebar-content",
  styles: [":where(:host) { display: contents; }"],
  template: `<div [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarContent {
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sidebar__content", this.className()),
  );
}

export interface SidebarGroupProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sidebar-group",
  styles: [":where(:host) { display: contents; }"],
  template: `<div [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarGroup {
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sidebar__group", this.className()),
  );
}

export interface SidebarGroupLabelProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sidebar-group-label",
  styles: [":where(:host) { display: contents; }"],
  template: `<div [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarGroupLabel {
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sidebar__group-label", this.className()),
  );
}

export interface SidebarGroupActionProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sidebar-group-action",
  imports: [UiButton],
  styles: [":where(:host) { display: contents; }"],
  template: `<button uiButton type="button" [attr.class]="rootClass()"><ng-content /></button>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarGroupAction {
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sidebar__group-action", this.className()),
  );
}

export interface SidebarGroupContentProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sidebar-group-content",
  styles: [":where(:host) { display: contents; }"],
  template: `<div [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarGroupContent {
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sidebar__group-content", this.className()),
  );
}

export interface SidebarMenuProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sidebar-menu",
  styles: [":where(:host) { display: contents; }"],
  template: `<ul [attr.class]="rootClass()">
    <ng-content />
  </ul>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarMenu {
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sidebar__menu", this.className()),
  );
}

export interface SidebarMenuItemProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sidebar-menu-item",
  styles: [":where(:host) { display: contents; }"],
  template: `<li [attr.class]="rootClass()"><ng-content /></li>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarMenuItem {
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sidebar__menu-item", this.className()),
  );
}

export interface SidebarMenuButtonProps {
  /** Marks the current item. */
  isActive?: boolean;
  /** Visual treatment; rendered as `data-variant`. */
  variant?: "default" | "outline";
  /** Control height; rendered as `data-size`. */
  size?: "default" | "sm";
  /** Shows on hover while the sidebar is collapsed to icons. */
  tooltip?: string | TemplateRef<unknown> | null;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sidebar-menu-button",
  imports: [UiButton, UiTooltip, UiTooltipTrigger, UiTooltipContent, NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <ng-container uiTooltip>
      <button
        uiButton
        uiTooltipTrigger
        type="button"
        [attr.class]="rootClass()"
        [attr.data-active]="isActive() ? 'true' : null"
        [attr.data-variant]="unstyled() ? null : variant()"
        [attr.data-size]="unstyled() ? null : size()"
      >
        <ng-content />
        @if (!isActive()) {
          <span class="ui-sidebar__menu-indicator" aria-hidden="true"></span>
        }
      </button>
      @if (tooltipTemplate() && collapsedToIcons()) {
        <div
          uiTooltipContent
          [side]="context.resolvedSide() === 'left' ? 'right' : 'left'"
          class="ui-sidebar__tooltip"
        >
          <ng-container *ngTemplateOutlet="tooltipTemplate()" />
        </div>
      } @else if (tooltipText() && collapsedToIcons()) {
        <div
          uiTooltipContent
          [side]="context.resolvedSide() === 'left' ? 'right' : 'left'"
          class="ui-sidebar__tooltip"
        >
          {{ tooltipText() }}
        </div>
      }
    </ng-container>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarMenuButton {
  protected readonly context = requireSidebar();

  readonly isActive = input(false);
  readonly variant = input<"default" | "outline">("default");
  readonly size = input<"default" | "sm">("default");
  readonly tooltip = input<string | TemplateRef<unknown> | null>(null);
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly collapsedToIcons = computed(
    () => this.context.resolvedCollapsible() === "icon" && this.context.state() === "collapsed",
  );
  protected readonly tooltipTemplate = computed(() => {
    const tooltip = this.tooltip();
    return tooltip !== null && typeof tooltip === "object" ? tooltip : null;
  });
  protected readonly tooltipText = computed(() => {
    const tooltip = this.tooltip();
    return typeof tooltip === "string" ? tooltip : null;
  });
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sidebar__menu-button", this.className()),
  );
}

export interface SidebarMenuActionProps {
  /** Renders the action visibly even before hover. */
  showOnHover?: boolean;
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sidebar-menu-action",
  imports: [UiButton],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <button
      uiButton
      type="button"
      [attr.data-show-on-hover]="showOnHover() ? 'true' : null"
      [attr.class]="rootClass()"
    >
      <ng-content />
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarMenuAction {
  readonly showOnHover = input(false);
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sidebar__menu-action", this.className()),
  );
}

export interface SidebarMenuBadgeProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sidebar-menu-badge",
  styles: [":where(:host) { display: contents; }"],
  template: `<div [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarMenuBadge {
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sidebar__menu-badge", this.className()),
  );
}

export interface SidebarMenuSkeletonProps {
  /** Shows the icon-sized block before the text bars. */
  showIcon?: boolean;
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sidebar-menu-skeleton",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div [attr.class]="rootClass()">
      @if (showIcon()) {
        <div class="ui-sidebar__menu-skeleton-icon" aria-hidden="true"></div>
      }
      <div class="ui-sidebar__menu-skeleton-text" aria-hidden="true"></div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarMenuSkeleton {
  readonly showIcon = input(false);
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sidebar__menu-skeleton", this.className()),
  );
}

export interface SidebarMenuSubProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sidebar-menu-sub",
  styles: [":where(:host) { display: contents; }"],
  template: `<ul [attr.class]="rootClass()">
    <ng-content />
  </ul>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarMenuSub {
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sidebar__menu-sub", this.className()),
  );
}

export interface SidebarMenuSubItemProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sidebar-menu-sub-item",
  styles: [":where(:host) { display: contents; }"],
  template: `<li [attr.class]="rootClass()"><ng-content /></li>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarMenuSubItem {
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sidebar__menu-sub-item", this.className()),
  );
}

export interface SidebarMenuSubButtonProps {
  /** Marks the current sub item. */
  isActive?: boolean;
  /** Control height; rendered as `data-size`. */
  size?: "md" | "sm";
  href?: string;
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sidebar-menu-sub-button",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <a
      [attr.class]="rootClass()"
      [attr.data-active]="isActive() ? 'true' : null"
      [attr.data-size]="unstyled() ? null : size()"
      [attr.href]="href() ?? null"
    >
      <ng-content />
    </a>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarMenuSubButton {
  readonly isActive = input(false);
  readonly size = input<"md" | "sm">("md");
  readonly href = input<string>();
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sidebar__menu-sub-button", this.className()),
  );
}
