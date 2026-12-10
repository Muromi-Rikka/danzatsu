"use client";

import { createContext, useContext, useMemo, type ComponentProps, type ReactNode } from "react";
import { Menubar as UIMenubar } from "@ui-sdk/react/menubar";
import {
  Menu as UIMenu,
  MenuCheckboxItem as UIMenuCheckboxItem,
  MenuContent as UIMenuContent,
  MenuGroup as UIMenuGroup,
  MenuItem as UIMenuItem,
  MenuItemIndicator as UIMenuItemIndicator,
  MenuRadioGroup as UIMenuRadioGroup,
  MenuRadioItem as UIMenuRadioItem,
  MenuSeparator as UIMenuSeparator,
  MenuShortcut as UIMenuShortcut,
  MenuSub as UIMenuSub,
  MenuSubContent as UIMenuSubContent,
  MenuSubTrigger as UIMenuSubTrigger,
  MenuTrigger as UIMenuTrigger,
} from "@ui-sdk/react/menu";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { asChildRender } from "../lib/slot";
import "@danzatsu/agent-ui-core/css/menubar/menubar.css";

export type MenubarVariant = "default" | "destructive";

export interface MenubarProps extends Omit<
  ComponentProps<typeof UIMenubar>,
  "className" | "children"
> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

type MenubarPortalDefaults = {
  container?: ComponentProps<typeof UIMenuContent>["container"];
};

const MenubarPortalContext = createContext<MenubarPortalDefaults>({});

export interface MenubarPortalProps {
  /** Renders the menu popup into this element instead of in place. */
  container?: ComponentProps<typeof UIMenuContent>["container"];
  children?: ReactNode;
}

/**
 * shadcn-shaped menubar on the ui-sdk menubar behavior: one tab stop, arrow
 * keys between triggers and between open menus come from `@ui-sdk/react`.
 */
export function Menubar({ unstyled = false, className, ...props }: MenubarProps) {
  return <UIMenubar {...props} className={unstyled ? className : cn("ui-menubar", className)} />;
}

export function MenubarPortal({ container, children }: MenubarPortalProps) {
  const value = useMemo(() => ({ container }), [container]);
  return <MenubarPortalContext.Provider value={value}>{children}</MenubarPortalContext.Provider>;
}

export type MenubarMenuProps = Omit<ComponentProps<typeof UIMenu>, "children"> & {
  children?: ReactNode;
};

export function MenubarMenu(props: MenubarMenuProps) {
  return <UIMenu {...props} />;
}

export type MenubarTriggerProps = Omit<
  ComponentProps<typeof UIMenuTrigger>,
  "className" | "children"
> & {
  asChild?: boolean;
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function MenubarTrigger({
  asChild = false,
  unstyled = false,
  className,
  children,
  render,
  ...props
}: MenubarTriggerProps) {
  const content = asChild ? {} : { children };
  return (
    <UIMenuTrigger
      {...props}
      {...content}
      render={asChild ? asChildRender(children) : render}
      className={unstyled ? className : cn("ui-menubar__trigger", className)}
    />
  );
}

export type MenubarContentProps = Omit<
  ComponentProps<typeof UIMenuContent>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function MenubarContent({ unstyled = false, className, ...props }: MenubarContentProps) {
  const defaults = useContext(MenubarPortalContext);
  return (
    <UIMenuContent
      {...props}
      container={props.container ?? defaults.container}
      className={unstyled ? className : cn("ui-menubar__content", className)}
    />
  );
}

export type MenubarGroupProps = Omit<
  ComponentProps<typeof UIMenuGroup>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function MenubarGroup({ unstyled = false, className, ...props }: MenubarGroupProps) {
  return (
    <UIMenuGroup {...props} className={unstyled ? className : cn("ui-menubar__group", className)} />
  );
}

export type MenubarLabelProps = ComponentProps<"div"> & {
  inset?: boolean;
  unstyled?: boolean;
  className?: string;
};

export function MenubarLabel({ inset, unstyled = false, className, ...props }: MenubarLabelProps) {
  return (
    <div
      {...props}
      data-inset={inset ? "true" : undefined}
      className={unstyled ? className : cn("ui-menubar__label", className)}
    />
  );
}

export type MenubarItemProps = Omit<ComponentProps<typeof UIMenuItem>, "className" | "children"> & {
  variant?: MenubarVariant;
  inset?: boolean;
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function MenubarItem({
  variant = "default",
  inset,
  unstyled = false,
  className,
  ...props
}: MenubarItemProps) {
  return (
    <UIMenuItem
      {...props}
      destructive={variant === "destructive"}
      data-variant={unstyled ? undefined : variant}
      data-inset={inset ? "true" : undefined}
      className={unstyled ? className : cn("ui-menubar__item", className)}
    />
  );
}

export type MenubarCheckboxItemProps = Omit<
  ComponentProps<typeof UIMenuCheckboxItem>,
  "className" | "children"
> & {
  inset?: boolean;
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function MenubarCheckboxItem({
  inset,
  unstyled = false,
  className,
  children,
  ...props
}: MenubarCheckboxItemProps) {
  return (
    <UIMenuCheckboxItem
      {...props}
      data-inset={inset ? "true" : undefined}
      className={unstyled ? className : cn("ui-menubar__item ui-menubar__checkbox-item", className)}
    >
      <UIMenuItemIndicator className="ui-menubar__indicator" />
      {children}
    </UIMenuCheckboxItem>
  );
}

export type MenubarRadioGroupProps = Omit<
  ComponentProps<typeof UIMenuRadioGroup>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function MenubarRadioGroup({
  unstyled = false,
  className,
  ...props
}: MenubarRadioGroupProps) {
  return (
    <UIMenuRadioGroup
      {...props}
      className={unstyled ? className : cn("ui-menubar__radio-group", className)}
    />
  );
}

export type MenubarRadioItemProps = Omit<
  ComponentProps<typeof UIMenuRadioItem>,
  "className" | "children"
> & {
  inset?: boolean;
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function MenubarRadioItem({
  inset,
  unstyled = false,
  className,
  children,
  closeOnSelect = true,
  ...props
}: MenubarRadioItemProps) {
  return (
    <UIMenuRadioItem
      {...props}
      closeOnSelect={closeOnSelect}
      data-inset={inset ? "true" : undefined}
      className={unstyled ? className : cn("ui-menubar__item ui-menubar__radio-item", className)}
    >
      <UIMenuItemIndicator className="ui-menubar__indicator" />
      {children}
    </UIMenuRadioItem>
  );
}

export type MenubarSeparatorProps = Omit<
  ComponentProps<typeof UIMenuSeparator>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
};

export function MenubarSeparator({ unstyled = false, className, ...props }: MenubarSeparatorProps) {
  return (
    <UIMenuSeparator
      {...props}
      className={unstyled ? className : cn("ui-menubar__separator", className)}
    />
  );
}

export type MenubarShortcutProps = Omit<
  ComponentProps<typeof UIMenuShortcut>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function MenubarShortcut({ unstyled = false, className, ...props }: MenubarShortcutProps) {
  return (
    <UIMenuShortcut
      {...props}
      className={unstyled ? className : cn("ui-menubar__shortcut", className)}
    />
  );
}

export type MenubarSubProps = Omit<ComponentProps<typeof UIMenuSub>, "children"> & {
  children?: ReactNode;
};

export function MenubarSub(props: MenubarSubProps) {
  return <UIMenuSub {...props} />;
}

export type MenubarSubTriggerProps = Omit<
  ComponentProps<typeof UIMenuSubTrigger>,
  "className" | "children"
> & {
  inset?: boolean;
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function MenubarSubTrigger({
  inset,
  unstyled = false,
  className,
  ...props
}: MenubarSubTriggerProps) {
  return (
    <UIMenuSubTrigger
      {...props}
      data-inset={inset ? "true" : undefined}
      className={unstyled ? className : cn("ui-menubar__sub-trigger", className)}
    />
  );
}

export type MenubarSubContentProps = Omit<
  ComponentProps<typeof UIMenuSubContent>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function MenubarSubContent({
  unstyled = false,
  className,
  ...props
}: MenubarSubContentProps) {
  return (
    <UIMenuSubContent
      {...props}
      className={unstyled ? className : cn("ui-menubar__sub-content", className)}
    />
  );
}
