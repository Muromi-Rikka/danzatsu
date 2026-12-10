"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ButtonHTMLAttributes,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
} from "react";
import {
  Drawer as UIDrawer,
  DrawerBackdrop as UIDrawerBackdrop,
  DrawerContent as UIDrawerContent,
} from "@ui-sdk/react/drawer";
import {
  Tooltip as UITooltip,
  TooltipContent as UITooltipContent,
  TooltipTrigger as UITooltipTrigger,
} from "@ui-sdk/react/tooltip";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { Button } from "../button";
import "@danzatsu/agent-ui-core/css/sidebar/sidebar.css";

type SidebarButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "onClick"> & {
  onClick?: (event: MouseEvent<HTMLElement>) => void;
};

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

const SidebarContext = createContext<SidebarContextValue | null>(null);

function useIsMobile(): boolean {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(max-width: 767px)");
    const update = () => setMobile(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return mobile;
}

export interface SidebarProviderProps extends Omit<ComponentProps<"div">, "className"> {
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
  children?: ReactNode;
}

export function SidebarProvider({
  defaultOpen = true,
  open: openProp,
  onOpenChange,
  collapsible = "offcanvas",
  side = "left",
  unstyled = false,
  className,
  children,
  ...props
}: SidebarProviderProps) {
  const isMobile = useIsMobile();
  const [openMobile, setOpenMobile] = useState(false);
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const open = openProp ?? uncontrolledOpen;
  const setOpen = useCallback(
    (next: boolean | ((value: boolean) => boolean)) => {
      const resolved = typeof next === "function" ? next(open) : next;
      if (openProp === undefined) setUncontrolledOpen(resolved);
      onOpenChange?.(resolved);
    },
    [open, onOpenChange, openProp],
  );
  const toggleSidebar = useCallback(() => {
    if (isMobile) setOpenMobile((value) => !value);
    else setOpen((value) => !value);
  }, [isMobile, setOpen]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "b" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [toggleSidebar]);

  const value = useMemo<SidebarContextValue>(
    () => ({
      state: open ? "expanded" : "collapsed",
      open,
      setOpen,
      openMobile,
      setOpenMobile,
      isMobile,
      toggleSidebar,
      collapsible,
      side,
    }),
    [collapsible, isMobile, open, openMobile, setOpen, side, toggleSidebar],
  );

  return (
    <SidebarContext.Provider value={value}>
      <div
        {...props}
        data-state={value.state}
        data-side={side}
        data-collapsible={collapsible}
        className={unstyled ? className : cn("ui-sidebar__provider", className)}
      >
        {children}
      </div>
    </SidebarContext.Provider>
  );
}

/** Reads the sidebar's open state and controls. Throws outside `SidebarProvider`. */
export function useSidebar(): SidebarContextValue {
  const context = useContext(SidebarContext);
  if (!context) throw new Error("useSidebar must be used within a SidebarProvider.");
  return context;
}

export interface SidebarProps extends Omit<ComponentProps<"aside">, "className"> {
  /** Edge the sidebar sits on; defaults to the provider's. */
  side?: SidebarSide;
  /** How the sidebar collapses; defaults to the provider's. */
  collapsible?: SidebarCollapsible;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function Sidebar({
  side,
  collapsible,
  unstyled = false,
  className,
  children,
  ...props
}: SidebarProps) {
  const context = useSidebar();
  const resolvedSide = side ?? context.side;
  const resolvedCollapsible = collapsible ?? context.collapsible;
  const sidebarClass = unstyled ? className : cn("ui-sidebar", className);

  if (context.isMobile) {
    return (
      <UIDrawer
        open={context.openMobile}
        onOpenChange={context.setOpenMobile}
        side={resolvedSide === "left" ? "start" : "end"}
        modal
      >
        <UIDrawerBackdrop className={unstyled ? undefined : "ui-sidebar__overlay"} />
        <UIDrawerContent
          aria-label="Sidebar"
          className={unstyled ? className : cn("ui-sidebar", "ui-sidebar--mobile", className)}
        >
          {children}
        </UIDrawerContent>
      </UIDrawer>
    );
  }

  return (
    <aside
      {...props}
      data-state={context.state}
      data-side={resolvedSide}
      data-collapsible={resolvedCollapsible}
      className={sidebarClass}
    >
      {children}
    </aside>
  );
}

export interface SidebarTriggerProps extends SidebarButtonProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function SidebarTrigger({
  unstyled = false,
  className,
  children,
  ...props
}: SidebarTriggerProps) {
  const context = useSidebar();
  return (
    <Button
      {...props}
      unstyled
      type="button"
      data-sidebar="trigger"
      aria-label={props["aria-label"] ?? "Toggle sidebar"}
      onClick={(event) => {
        props.onClick?.(event);
        context.toggleSidebar();
      }}
      className={unstyled ? className : cn("ui-sidebar__trigger", className)}
    >
      {children ?? <PanelIcon />}
    </Button>
  );
}

export interface SidebarRailProps extends SidebarButtonProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export function SidebarRail({ unstyled = false, className, ...props }: SidebarRailProps) {
  const context = useSidebar();
  return (
    <Button
      {...props}
      unstyled
      type="button"
      tabIndex={-1}
      data-sidebar="rail"
      aria-label="Toggle sidebar"
      title="Toggle sidebar"
      onClick={context.toggleSidebar}
      className={unstyled ? className : cn("ui-sidebar__rail", className)}
    />
  );
}

export interface SidebarInsetProps extends Omit<ComponentProps<"main">, "className"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export function SidebarInset({ unstyled = false, className, ...props }: SidebarInsetProps) {
  return <main {...props} className={unstyled ? className : cn("ui-sidebar__inset", className)} />;
}

export interface SidebarInputProps extends Omit<ComponentProps<"input">, "className"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export function SidebarInput({ unstyled = false, className, ...props }: SidebarInputProps) {
  return <input {...props} className={unstyled ? className : cn("ui-sidebar__input", className)} />;
}

export interface SidebarHeaderProps extends Omit<ComponentProps<"div">, "className"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export function SidebarHeader({ unstyled = false, className, ...props }: SidebarHeaderProps) {
  return <div {...props} className={unstyled ? className : cn("ui-sidebar__header", className)} />;
}

export interface SidebarFooterProps extends Omit<ComponentProps<"div">, "className"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export function SidebarFooter({ unstyled = false, className, ...props }: SidebarFooterProps) {
  return <div {...props} className={unstyled ? className : cn("ui-sidebar__footer", className)} />;
}

export interface SidebarSeparatorProps extends Omit<ComponentProps<"div">, "className"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export function SidebarSeparator({ unstyled = false, className, ...props }: SidebarSeparatorProps) {
  return (
    <div
      {...props}
      role="separator"
      aria-hidden="true"
      className={unstyled ? className : cn("ui-sidebar__separator", className)}
    />
  );
}

export interface SidebarContentProps extends Omit<ComponentProps<"div">, "className"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export function SidebarContent({ unstyled = false, className, ...props }: SidebarContentProps) {
  return <div {...props} className={unstyled ? className : cn("ui-sidebar__content", className)} />;
}

export interface SidebarGroupProps extends Omit<ComponentProps<"div">, "className"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export function SidebarGroup({ unstyled = false, className, ...props }: SidebarGroupProps) {
  return <div {...props} className={unstyled ? className : cn("ui-sidebar__group", className)} />;
}

export interface SidebarGroupLabelProps extends Omit<ComponentProps<"div">, "className"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export function SidebarGroupLabel({
  unstyled = false,
  className,
  ...props
}: SidebarGroupLabelProps) {
  return (
    <div {...props} className={unstyled ? className : cn("ui-sidebar__group-label", className)} />
  );
}

export interface SidebarGroupActionProps extends SidebarButtonProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export function SidebarGroupAction({
  unstyled = false,
  className,
  ...props
}: SidebarGroupActionProps) {
  return (
    <Button
      {...props}
      unstyled
      type="button"
      className={unstyled ? className : cn("ui-sidebar__group-action", className)}
    />
  );
}

export interface SidebarGroupContentProps extends Omit<ComponentProps<"div">, "className"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export function SidebarGroupContent({
  unstyled = false,
  className,
  ...props
}: SidebarGroupContentProps) {
  return (
    <div {...props} className={unstyled ? className : cn("ui-sidebar__group-content", className)} />
  );
}

export interface SidebarMenuProps extends Omit<ComponentProps<"ul">, "className"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export function SidebarMenu({ unstyled = false, className, ...props }: SidebarMenuProps) {
  return <ul {...props} className={unstyled ? className : cn("ui-sidebar__menu", className)} />;
}

export interface SidebarMenuItemProps extends Omit<ComponentProps<"li">, "className"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export function SidebarMenuItem({ unstyled = false, className, ...props }: SidebarMenuItemProps) {
  return (
    <li {...props} className={unstyled ? className : cn("ui-sidebar__menu-item", className)} />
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
  tooltip?: ReactNode;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function SidebarMenuButton({
  isActive = false,
  variant = "default",
  size = "default",
  tooltip,
  unstyled = false,
  className,
  children,
  ...props
}: SidebarMenuButtonProps) {
  const context = useSidebar();
  const styled = !unstyled;
  const collapsedToIcons = context.collapsible === "icon" && context.state === "collapsed";
  const button = (
    <Button
      {...props}
      unstyled
      type="button"
      data-active={isActive ? "true" : undefined}
      data-variant={styled ? variant : undefined}
      data-size={styled ? size : undefined}
      className={styled ? cn("ui-sidebar__menu-button", className) : className}
    >
      {children}
      {isActive ? null : <span className="ui-sidebar__menu-indicator" aria-hidden="true" />}
    </Button>
  );

  if (!tooltip || !collapsedToIcons) return button;

  return (
    <UITooltip>
      <UITooltipTrigger render={button} />
      <UITooltipContent
        side={context.side === "left" ? "right" : "left"}
        className="ui-sidebar__tooltip"
      >
        {tooltip}
      </UITooltipContent>
    </UITooltip>
  );
}

export interface SidebarMenuActionProps extends SidebarButtonProps {
  /** Renders the action visibly even before hover. */
  showOnHover?: boolean;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export function SidebarMenuAction({
  showOnHover = false,
  unstyled = false,
  className,
  ...props
}: SidebarMenuActionProps) {
  return (
    <Button
      {...props}
      unstyled
      type="button"
      data-show-on-hover={showOnHover ? "true" : undefined}
      className={unstyled ? className : cn("ui-sidebar__menu-action", className)}
    />
  );
}

export interface SidebarMenuBadgeProps extends Omit<ComponentProps<"div">, "className"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export function SidebarMenuBadge({ unstyled = false, className, ...props }: SidebarMenuBadgeProps) {
  return (
    <div {...props} className={unstyled ? className : cn("ui-sidebar__menu-badge", className)} />
  );
}

export interface SidebarMenuSkeletonProps extends Omit<ComponentProps<"div">, "className"> {
  /** Shows the icon-sized block before the text bars. */
  showIcon?: boolean;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export function SidebarMenuSkeleton({
  showIcon = false,
  unstyled = false,
  className,
  ...props
}: SidebarMenuSkeletonProps) {
  return (
    <div {...props} className={unstyled ? className : cn("ui-sidebar__menu-skeleton", className)}>
      {showIcon ? <div className="ui-sidebar__menu-skeleton-icon" aria-hidden="true" /> : null}
      <div className="ui-sidebar__menu-skeleton-text" aria-hidden="true" />
    </div>
  );
}

export interface SidebarMenuSubProps extends Omit<ComponentProps<"ul">, "className"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export function SidebarMenuSub({ unstyled = false, className, ...props }: SidebarMenuSubProps) {
  return <ul {...props} className={unstyled ? className : cn("ui-sidebar__menu-sub", className)} />;
}

export interface SidebarMenuSubItemProps extends Omit<ComponentProps<"li">, "className"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export function SidebarMenuSubItem({
  unstyled = false,
  className,
  ...props
}: SidebarMenuSubItemProps) {
  return (
    <li {...props} className={unstyled ? className : cn("ui-sidebar__menu-sub-item", className)} />
  );
}

export interface SidebarMenuSubButtonProps extends Omit<ComponentProps<"a">, "className"> {
  /** Marks the current sub item. */
  isActive?: boolean;
  /** Control height; rendered as `data-size`. */
  size?: "md" | "sm";
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export function SidebarMenuSubButton({
  isActive = false,
  size = "md",
  unstyled = false,
  className,
  children,
  ...props
}: SidebarMenuSubButtonProps) {
  const styled = !unstyled;
  return (
    <a
      {...props}
      data-active={isActive ? "true" : undefined}
      data-size={styled ? size : undefined}
      className={styled ? cn("ui-sidebar__menu-sub-button", className) : className}
    >
      {children}
    </a>
  );
}

function PanelIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <rect x="2" y="2.5" width="12" height="11" rx="1.5" />
      <path d="M6 2.5v11" />
    </svg>
  );
}
