"use client";

import { Show, createContext, createSignal, onSettled, omit, useContext } from "solid-js";
import type { JSX } from "@solidjs/web";
import {
  Drawer as UIDrawer,
  DrawerBackdrop as UIDrawerBackdrop,
  DrawerContent as UIDrawerContent,
} from "@ui-sdk/solid/drawer";
import {
  Tooltip as UITooltip,
  TooltipContent as UITooltipContent,
  TooltipTrigger as UITooltipTrigger,
} from "@ui-sdk/solid/tooltip";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { Button, type ButtonProps } from "../button";
import "@danzatsu/agent-ui-core/css/sidebar/sidebar.css";

type SidebarButtonProps = Omit<
  JSX.ButtonHTMLAttributes<HTMLButtonElement>,
  "class" | "onClick" | "disabled" | "style"
> & {
  onClick?: JSX.EventHandler<HTMLElement, MouseEvent>;
  disabled?: boolean;
  style?: ButtonProps["style"];
};

export type SidebarSide = "left" | "right";
export type SidebarCollapsible = "none" | "offcanvas" | "icon";
export type SidebarState = "expanded" | "collapsed";

export interface SidebarContextValue {
  state: () => SidebarState;
  open: () => boolean;
  setOpen: (open: boolean | ((value: boolean) => boolean)) => void;
  openMobile: () => boolean;
  setOpenMobile: (open: boolean) => void;
  isMobile: () => boolean;
  toggleSidebar: () => void;
  collapsible: () => SidebarCollapsible;
  side: () => SidebarSide;
}

const SidebarContext = createContext<SidebarContextValue | null>(null);

export interface SidebarProviderProps extends Omit<JSX.HTMLAttributes<HTMLDivElement>, "class"> {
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
  /** Merged with the base class, never replaced. */
  class?: string;
}

export function SidebarProvider(props: SidebarProviderProps): JSX.Element {
  const [openMobile, setOpenMobile] = createSignal(false);
  const [uncontrolledOpen, setUncontrolledOpen] = createSignal(props.defaultOpen ?? true);
  const [isMobile, setIsMobile] = createSignal(false);
  const open = () => props.open ?? uncontrolledOpen();
  const collapsible = () => props.collapsible ?? "offcanvas";
  const side = () => props.side ?? "left";
  const setOpen = (next: boolean | ((value: boolean) => boolean)) => {
    const resolved = typeof next === "function" ? next(open()) : next;
    if (props.open === undefined) setUncontrolledOpen(resolved);
    props.onOpenChange?.(resolved);
  };
  const toggleSidebar = () => {
    if (isMobile()) setOpenMobile((value) => !value);
    else setOpen((value) => !value);
  };

  onSettled(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobile(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  });

  onSettled(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "b" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  const value: SidebarContextValue = {
    state: () => (open() ? "expanded" : "collapsed"),
    open,
    setOpen,
    openMobile,
    setOpenMobile,
    isMobile,
    toggleSidebar,
    collapsible,
    side,
  };

  return (
    <SidebarContext value={value}>
      <div
        data-state={open() ? "expanded" : "collapsed"}
        data-side={side()}
        data-collapsible={collapsible()}
        class={props.unstyled ? props.class : cn("ui-sidebar__provider", props.class)}
      >
        {props.children}
      </div>
    </SidebarContext>
  );
}

/** Reads the sidebar's open state and controls. Throws outside `SidebarProvider`. */
export function useSidebar(): SidebarContextValue {
  const context = useContext(SidebarContext);
  if (!context) throw new Error("useSidebar must be used within a SidebarProvider.");
  return context;
}

export interface SidebarProps extends Omit<JSX.HTMLAttributes<HTMLElement>, "class"> {
  /** Edge the sidebar sits on; defaults to the provider's. */
  side?: SidebarSide;
  /** How the sidebar collapses; defaults to the provider's. */
  collapsible?: SidebarCollapsible;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export function Sidebar(props: SidebarProps): JSX.Element {
  const context = useSidebar();
  const resolvedSide = () => props.side ?? context.side();
  const resolvedCollapsible = () => props.collapsible ?? context.collapsible();

  return (
    <Show
      when={context.isMobile()}
      fallback={
        <aside
          {...omit(props, "side", "collapsible", "unstyled", "class")}
          data-state={context.state()}
          data-side={resolvedSide()}
          data-collapsible={resolvedCollapsible()}
          class={props.unstyled ? props.class : cn("ui-sidebar", props.class)}
        >
          {props.children}
        </aside>
      }
    >
      <UIDrawer
        open={context.openMobile()}
        onOpenChange={context.setOpenMobile}
        side={resolvedSide() === "left" ? "start" : "end"}
        modal
      >
        <UIDrawerBackdrop class={props.unstyled ? undefined : "ui-sidebar__overlay"} />
        <UIDrawerContent
          aria-label="Sidebar"
          class={props.unstyled ? props.class : cn("ui-sidebar", "ui-sidebar--mobile", props.class)}
        >
          {props.children}
        </UIDrawerContent>
      </UIDrawer>
    </Show>
  );
}

export interface SidebarTriggerProps extends SidebarButtonProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export function SidebarTrigger(props: SidebarTriggerProps): JSX.Element {
  const context = useSidebar();
  return (
    <Button
      {...omit(props, "unstyled", "class", "onClick")}
      unstyled
      type="button"
      data-sidebar="trigger"
      aria-label={props["aria-label"] ?? "Toggle sidebar"}
      onClick={(event) => {
        if (typeof props.onClick === "function") props.onClick(event);
        context.toggleSidebar();
      }}
      class={props.unstyled ? props.class : cn("ui-sidebar__trigger", props.class)}
    >
      {props.children ?? <PanelIcon />}
    </Button>
  );
}

export interface SidebarRailProps extends SidebarButtonProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export function SidebarRail(props: SidebarRailProps): JSX.Element {
  const context = useSidebar();
  return (
    <Button
      {...omit(props, "unstyled", "class")}
      unstyled
      type="button"
      tabindex={-1}
      data-sidebar="rail"
      aria-label="Toggle sidebar"
      title="Toggle sidebar"
      onClick={context.toggleSidebar}
      class={props.unstyled ? props.class : cn("ui-sidebar__rail", props.class)}
    />
  );
}

export interface SidebarInsetProps extends Omit<JSX.HTMLAttributes<HTMLElement>, "class"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export function SidebarInset(props: SidebarInsetProps): JSX.Element {
  return (
    <main
      {...omit(props, "unstyled", "class")}
      class={props.unstyled ? props.class : cn("ui-sidebar__inset", props.class)}
    />
  );
}

export interface SidebarInputProps extends Omit<
  JSX.InputHTMLAttributes<HTMLInputElement>,
  "class"
> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export function SidebarInput(props: SidebarInputProps): JSX.Element {
  return (
    <input
      {...omit(props, "unstyled", "class")}
      class={props.unstyled ? props.class : cn("ui-sidebar__input", props.class)}
    />
  );
}

export interface SidebarHeaderProps extends Omit<JSX.HTMLAttributes<HTMLDivElement>, "class"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export function SidebarHeader(props: SidebarHeaderProps): JSX.Element {
  return (
    <div
      {...omit(props, "unstyled", "class")}
      class={props.unstyled ? props.class : cn("ui-sidebar__header", props.class)}
    />
  );
}

export interface SidebarFooterProps extends Omit<JSX.HTMLAttributes<HTMLDivElement>, "class"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export function SidebarFooter(props: SidebarFooterProps): JSX.Element {
  return (
    <div
      {...omit(props, "unstyled", "class")}
      class={props.unstyled ? props.class : cn("ui-sidebar__footer", props.class)}
    />
  );
}

export interface SidebarSeparatorProps extends Omit<JSX.HTMLAttributes<HTMLDivElement>, "class"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export function SidebarSeparator(props: SidebarSeparatorProps): JSX.Element {
  return (
    <div
      {...omit(props, "unstyled", "class")}
      role="separator"
      aria-hidden="true"
      class={props.unstyled ? props.class : cn("ui-sidebar__separator", props.class)}
    />
  );
}

export interface SidebarContentProps extends Omit<JSX.HTMLAttributes<HTMLDivElement>, "class"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export function SidebarContent(props: SidebarContentProps): JSX.Element {
  return (
    <div
      {...omit(props, "unstyled", "class")}
      class={props.unstyled ? props.class : cn("ui-sidebar__content", props.class)}
    />
  );
}

export interface SidebarGroupProps extends Omit<JSX.HTMLAttributes<HTMLDivElement>, "class"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export function SidebarGroup(props: SidebarGroupProps): JSX.Element {
  return (
    <div
      {...omit(props, "unstyled", "class")}
      class={props.unstyled ? props.class : cn("ui-sidebar__group", props.class)}
    />
  );
}

export interface SidebarGroupLabelProps extends Omit<JSX.HTMLAttributes<HTMLDivElement>, "class"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export function SidebarGroupLabel(props: SidebarGroupLabelProps): JSX.Element {
  return (
    <div
      {...omit(props, "unstyled", "class")}
      class={props.unstyled ? props.class : cn("ui-sidebar__group-label", props.class)}
    />
  );
}

export interface SidebarGroupActionProps extends SidebarButtonProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export function SidebarGroupAction(props: SidebarGroupActionProps): JSX.Element {
  return (
    <Button
      {...omit(props, "unstyled", "class")}
      unstyled
      type="button"
      class={props.unstyled ? props.class : cn("ui-sidebar__group-action", props.class)}
    />
  );
}

export interface SidebarGroupContentProps extends Omit<
  JSX.HTMLAttributes<HTMLDivElement>,
  "class"
> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export function SidebarGroupContent(props: SidebarGroupContentProps): JSX.Element {
  return (
    <div
      {...omit(props, "unstyled", "class")}
      class={props.unstyled ? props.class : cn("ui-sidebar__group-content", props.class)}
    />
  );
}

export interface SidebarMenuProps extends Omit<JSX.HTMLAttributes<HTMLUListElement>, "class"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export function SidebarMenu(props: SidebarMenuProps): JSX.Element {
  return (
    <ul
      {...omit(props, "unstyled", "class")}
      class={props.unstyled ? props.class : cn("ui-sidebar__menu", props.class)}
    />
  );
}

export interface SidebarMenuItemProps extends Omit<JSX.LiHTMLAttributes<HTMLLIElement>, "class"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export function SidebarMenuItem(props: SidebarMenuItemProps): JSX.Element {
  return (
    <li
      {...omit(props, "unstyled", "class")}
      class={props.unstyled ? props.class : cn("ui-sidebar__menu-item", props.class)}
    />
  );
}

export interface SidebarMenuButtonProps extends SidebarButtonProps {
  /** Marks the current item. */
  isActive?: boolean;
  /** Visual treatment; rendered as `data-variant`. */
  variant?: "default" | "outline";
  /** Control height; rendered as `data-size`. */
  size?: "default" | "sm";
  /** Shows on hover while the sidebar is collapsed to icons. */
  tooltip?: JSX.Element | string;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export function SidebarMenuButton(props: SidebarMenuButtonProps): JSX.Element {
  const context = useSidebar();
  const collapsedToIcons = () =>
    context.collapsible() === "icon" && context.state() === "collapsed";
  const renderButton = (triggerProps?: ButtonProps) => (
    <Button
      {...triggerProps}
      {...omit(props, "isActive", "variant", "size", "tooltip", "unstyled", "class")}
      unstyled
      type="button"
      data-active={props.isActive ? "true" : undefined}
      data-variant={props.unstyled ? undefined : (props.variant ?? "default")}
      data-size={props.unstyled ? undefined : (props.size ?? "default")}
      class={props.unstyled ? props.class : cn("ui-sidebar__menu-button", props.class)}
    >
      {props.children}
      {props.isActive ? null : <span class="ui-sidebar__menu-indicator" aria-hidden="true" />}
    </Button>
  );

  return (
    <Show when={props.tooltip && collapsedToIcons()} fallback={renderButton()}>
      <UITooltip>
        <UITooltipTrigger render={renderButton} />
        <UITooltipContent
          side={context.side() === "left" ? "right" : "left"}
          class="ui-sidebar__tooltip"
        >
          {props.tooltip}
        </UITooltipContent>
      </UITooltip>
    </Show>
  );
}

export interface SidebarMenuActionProps extends SidebarButtonProps {
  /** Renders the action visibly even before hover. */
  showOnHover?: boolean;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export function SidebarMenuAction(props: SidebarMenuActionProps): JSX.Element {
  return (
    <Button
      {...omit(props, "showOnHover", "unstyled", "class")}
      unstyled
      type="button"
      data-show-on-hover={props.showOnHover ? "true" : undefined}
      class={props.unstyled ? props.class : cn("ui-sidebar__menu-action", props.class)}
    />
  );
}

export interface SidebarMenuBadgeProps extends Omit<JSX.HTMLAttributes<HTMLDivElement>, "class"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export function SidebarMenuBadge(props: SidebarMenuBadgeProps): JSX.Element {
  return (
    <div
      {...omit(props, "unstyled", "class")}
      class={props.unstyled ? props.class : cn("ui-sidebar__menu-badge", props.class)}
    />
  );
}

export interface SidebarMenuSkeletonProps extends Omit<
  JSX.HTMLAttributes<HTMLDivElement>,
  "class"
> {
  /** Shows the icon-sized block before the text bars. */
  showIcon?: boolean;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export function SidebarMenuSkeleton(props: SidebarMenuSkeletonProps): JSX.Element {
  return (
    <div
      {...omit(props, "showIcon", "unstyled", "class")}
      class={props.unstyled ? props.class : cn("ui-sidebar__menu-skeleton", props.class)}
    >
      {props.showIcon ? <div class="ui-sidebar__menu-skeleton-icon" aria-hidden="true" /> : null}
      <div class="ui-sidebar__menu-skeleton-text" aria-hidden="true" />
    </div>
  );
}

export interface SidebarMenuSubProps extends Omit<JSX.HTMLAttributes<HTMLUListElement>, "class"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export function SidebarMenuSub(props: SidebarMenuSubProps): JSX.Element {
  return (
    <ul
      {...omit(props, "unstyled", "class")}
      class={props.unstyled ? props.class : cn("ui-sidebar__menu-sub", props.class)}
    />
  );
}

export interface SidebarMenuSubItemProps extends Omit<
  JSX.LiHTMLAttributes<HTMLLIElement>,
  "class"
> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export function SidebarMenuSubItem(props: SidebarMenuSubItemProps): JSX.Element {
  return (
    <li
      {...omit(props, "unstyled", "class")}
      class={props.unstyled ? props.class : cn("ui-sidebar__menu-sub-item", props.class)}
    />
  );
}

export interface SidebarMenuSubButtonProps extends Omit<
  JSX.AnchorHTMLAttributes<HTMLAnchorElement>,
  "class"
> {
  /** Marks the current sub item. */
  isActive?: boolean;
  /** Control height; rendered as `data-size`. */
  size?: "md" | "sm";
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export function SidebarMenuSubButton(props: SidebarMenuSubButtonProps): JSX.Element {
  return (
    <a
      {...omit(props, "isActive", "size", "unstyled", "class")}
      data-active={props.isActive ? "true" : undefined}
      data-size={props.unstyled ? undefined : (props.size ?? "md")}
      class={props.unstyled ? props.class : cn("ui-sidebar__menu-sub-button", props.class)}
    >
      {props.children}
    </a>
  );
}

function PanelIcon(): JSX.Element {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      aria-hidden="true"
    >
      <rect x="2" y="2.5" width="12" height="11" rx="1.5" />
      <path d="M6 2.5v11" />
    </svg>
  );
}
