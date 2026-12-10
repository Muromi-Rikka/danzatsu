"use client";

import type { ComponentProps, ReactNode } from "react";
import {
  Menu as UIMenu,
  MenuCheckboxItem as UIMenuCheckboxItem,
  MenuContent as UIMenuContent,
  MenuContextTrigger as UIMenuContextTrigger,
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
} from "@ui-sdk/react/menu";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { asChildRender } from "../lib/slot";
import "@danzatsu/agent-ui-core/css/context-menu/context-menu.css";

export type ContextMenuVariant = "default" | "destructive";

export interface ContextMenuProps extends Omit<ComponentProps<typeof UIMenu>, "children"> {
  children?: ReactNode;
}

/**
 * shadcn-shaped context menu on the ui-sdk menu behavior: right-click and
 * long-press opening, focus, arrow keys and dismissal come from `@ui-sdk/react`.
 */
export function ContextMenu(props: ContextMenuProps) {
  return <UIMenu {...props} />;
}

export type ContextMenuTriggerProps = Omit<
  ComponentProps<typeof UIMenuContextTrigger>,
  "className" | "children"
> & {
  asChild?: boolean;
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function ContextMenuTrigger({
  asChild = false,
  unstyled = false,
  className,
  children,
  render,
  ...props
}: ContextMenuTriggerProps) {
  const content = asChild ? {} : { children };
  return (
    <UIMenuContextTrigger
      {...props}
      {...content}
      render={asChild ? asChildRender(children) : render}
      className={unstyled ? className : cn("ui-context-menu__trigger", className)}
    />
  );
}

export type ContextMenuContentProps = Omit<
  ComponentProps<typeof UIMenuContent>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function ContextMenuContent({
  unstyled = false,
  className,
  ...props
}: ContextMenuContentProps) {
  return (
    <UIMenuContent
      {...props}
      className={unstyled ? className : cn("ui-context-menu__content", className)}
    />
  );
}

export type ContextMenuGroupProps = Omit<
  ComponentProps<typeof UIMenuGroup>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function ContextMenuGroup({ unstyled = false, className, ...props }: ContextMenuGroupProps) {
  return (
    <UIMenuGroup
      {...props}
      className={unstyled ? className : cn("ui-context-menu__group", className)}
    />
  );
}

export type ContextMenuLabelProps = ComponentProps<"div"> & {
  inset?: boolean;
  unstyled?: boolean;
  className?: string;
};

export function ContextMenuLabel({
  inset,
  unstyled = false,
  className,
  ...props
}: ContextMenuLabelProps) {
  return (
    <div
      {...props}
      data-inset={inset ? "true" : undefined}
      className={unstyled ? className : cn("ui-context-menu__label", className)}
    />
  );
}

export type ContextMenuItemProps = Omit<
  ComponentProps<typeof UIMenuItem>,
  "className" | "children"
> & {
  variant?: ContextMenuVariant;
  inset?: boolean;
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function ContextMenuItem({
  variant = "default",
  inset,
  unstyled = false,
  className,
  ...props
}: ContextMenuItemProps) {
  return (
    <UIMenuItem
      {...props}
      destructive={variant === "destructive"}
      data-variant={unstyled ? undefined : variant}
      data-inset={inset ? "true" : undefined}
      className={unstyled ? className : cn("ui-context-menu__item", className)}
    />
  );
}

export type ContextMenuCheckboxItemProps = Omit<
  ComponentProps<typeof UIMenuCheckboxItem>,
  "className" | "children"
> & {
  inset?: boolean;
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function ContextMenuCheckboxItem({
  inset,
  unstyled = false,
  className,
  children,
  ...props
}: ContextMenuCheckboxItemProps) {
  return (
    <UIMenuCheckboxItem
      {...props}
      data-inset={inset ? "true" : undefined}
      className={
        unstyled ? className : cn("ui-context-menu__item ui-context-menu__checkbox-item", className)
      }
    >
      <UIMenuItemIndicator className="ui-context-menu__indicator" />
      {children}
    </UIMenuCheckboxItem>
  );
}

export type ContextMenuRadioGroupProps = Omit<
  ComponentProps<typeof UIMenuRadioGroup>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function ContextMenuRadioGroup({
  unstyled = false,
  className,
  ...props
}: ContextMenuRadioGroupProps) {
  return (
    <UIMenuRadioGroup
      {...props}
      className={unstyled ? className : cn("ui-context-menu__radio-group", className)}
    />
  );
}

export type ContextMenuRadioItemProps = Omit<
  ComponentProps<typeof UIMenuRadioItem>,
  "className" | "children"
> & {
  inset?: boolean;
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function ContextMenuRadioItem({
  inset,
  unstyled = false,
  className,
  children,
  closeOnSelect = true,
  ...props
}: ContextMenuRadioItemProps) {
  return (
    <UIMenuRadioItem
      {...props}
      closeOnSelect={closeOnSelect}
      data-inset={inset ? "true" : undefined}
      className={
        unstyled ? className : cn("ui-context-menu__item ui-context-menu__radio-item", className)
      }
    >
      <UIMenuItemIndicator className="ui-context-menu__indicator" />
      {children}
    </UIMenuRadioItem>
  );
}

export type ContextMenuSeparatorProps = Omit<
  ComponentProps<typeof UIMenuSeparator>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
};

export function ContextMenuSeparator({
  unstyled = false,
  className,
  ...props
}: ContextMenuSeparatorProps) {
  return (
    <UIMenuSeparator
      {...props}
      className={unstyled ? className : cn("ui-context-menu__separator", className)}
    />
  );
}

export type ContextMenuShortcutProps = Omit<
  ComponentProps<typeof UIMenuShortcut>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function ContextMenuShortcut({
  unstyled = false,
  className,
  ...props
}: ContextMenuShortcutProps) {
  return (
    <UIMenuShortcut
      {...props}
      className={unstyled ? className : cn("ui-context-menu__shortcut", className)}
    />
  );
}

export type ContextMenuSubProps = Omit<ComponentProps<typeof UIMenuSub>, "children"> & {
  children?: ReactNode;
};

export function ContextMenuSub(props: ContextMenuSubProps) {
  return <UIMenuSub {...props} />;
}

export type ContextMenuSubTriggerProps = Omit<
  ComponentProps<typeof UIMenuSubTrigger>,
  "className" | "children"
> & {
  inset?: boolean;
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function ContextMenuSubTrigger({
  inset,
  unstyled = false,
  className,
  ...props
}: ContextMenuSubTriggerProps) {
  return (
    <UIMenuSubTrigger
      {...props}
      data-inset={inset ? "true" : undefined}
      className={unstyled ? className : cn("ui-context-menu__sub-trigger", className)}
    />
  );
}

export type ContextMenuSubContentProps = Omit<
  ComponentProps<typeof UIMenuSubContent>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function ContextMenuSubContent({
  unstyled = false,
  className,
  ...props
}: ContextMenuSubContentProps) {
  return (
    <UIMenuSubContent
      {...props}
      className={unstyled ? className : cn("ui-context-menu__sub-content", className)}
    />
  );
}
