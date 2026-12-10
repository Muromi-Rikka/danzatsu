"use client";

import { createContext, useContext, useMemo, type ComponentProps, type ReactNode } from "react";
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
import "@danzatsu/agent-ui-core/css/dropdown-menu/dropdown-menu.css";

export type DropdownMenuVariant = "default" | "destructive";

export interface DropdownMenuProps extends Omit<ComponentProps<typeof UIMenu>, "children"> {
  children?: ReactNode;
}

type DropdownMenuPortalDefaults = {
  container?: ComponentProps<typeof UIMenuContent>["container"];
};

const DropdownMenuPortalContext = createContext<DropdownMenuPortalDefaults>({});

export interface DropdownMenuPortalProps {
  /** Renders the menu popup into this element instead of in place. */
  container?: ComponentProps<typeof UIMenuContent>["container"];
  children?: ReactNode;
}

/**
 * shadcn-shaped dropdown menu on the ui-sdk menu behavior: focus, arrow keys,
 * typeahead, dismissal and focus return come from `@ui-sdk/react`.
 */
export function DropdownMenu(props: DropdownMenuProps) {
  return <UIMenu {...props} />;
}

export function DropdownMenuPortal({ container, children }: DropdownMenuPortalProps) {
  const value = useMemo(() => ({ container }), [container]);
  return (
    <DropdownMenuPortalContext.Provider value={value}>
      {children}
    </DropdownMenuPortalContext.Provider>
  );
}

export type DropdownMenuTriggerProps = Omit<
  ComponentProps<typeof UIMenuTrigger>,
  "className" | "children"
> & {
  asChild?: boolean;
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function DropdownMenuTrigger({
  asChild = false,
  unstyled = false,
  className,
  children,
  render,
  ...props
}: DropdownMenuTriggerProps) {
  const content = asChild ? {} : { children };
  return (
    <UIMenuTrigger
      {...props}
      {...content}
      render={asChild ? asChildRender(children) : render}
      className={unstyled ? className : cn("ui-dropdown-menu__trigger", className)}
    />
  );
}

export type DropdownMenuContentProps = Omit<
  ComponentProps<typeof UIMenuContent>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function DropdownMenuContent({
  unstyled = false,
  className,
  children,
  container,
  sideOffset = 4,
  ...props
}: DropdownMenuContentProps) {
  const defaults = useContext(DropdownMenuPortalContext);
  return (
    <UIMenuContent
      {...props}
      sideOffset={sideOffset}
      container={container ?? defaults.container}
      className={unstyled ? className : cn("ui-dropdown-menu__content", className)}
    >
      {children}
    </UIMenuContent>
  );
}

export type DropdownMenuGroupProps = Omit<
  ComponentProps<typeof UIMenuGroup>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function DropdownMenuGroup({
  unstyled = false,
  className,
  ...props
}: DropdownMenuGroupProps) {
  return (
    <UIMenuGroup
      {...props}
      className={unstyled ? className : cn("ui-dropdown-menu__group", className)}
    />
  );
}

export type DropdownMenuLabelProps = ComponentProps<"div"> & {
  /** Indents the label to line up with items that carry an icon. */
  inset?: boolean;
  unstyled?: boolean;
  className?: string;
};

export function DropdownMenuLabel({
  inset,
  unstyled = false,
  className,
  ...props
}: DropdownMenuLabelProps) {
  return (
    <div
      {...props}
      data-inset={inset ? "true" : undefined}
      className={unstyled ? className : cn("ui-dropdown-menu__label", className)}
    />
  );
}

export type DropdownMenuItemProps = Omit<
  ComponentProps<typeof UIMenuItem>,
  "className" | "children"
> & {
  variant?: DropdownMenuVariant;
  inset?: boolean;
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function DropdownMenuItem({
  variant = "default",
  inset,
  unstyled = false,
  className,
  ...props
}: DropdownMenuItemProps) {
  return (
    <UIMenuItem
      {...props}
      destructive={variant === "destructive"}
      data-variant={unstyled ? undefined : variant}
      data-inset={inset ? "true" : undefined}
      className={unstyled ? className : cn("ui-dropdown-menu__item", className)}
    />
  );
}

export type DropdownMenuCheckboxItemProps = Omit<
  ComponentProps<typeof UIMenuCheckboxItem>,
  "className" | "children"
> & {
  inset?: boolean;
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function DropdownMenuCheckboxItem({
  inset,
  unstyled = false,
  className,
  children,
  ...props
}: DropdownMenuCheckboxItemProps) {
  return (
    <UIMenuCheckboxItem
      {...props}
      data-inset={inset ? "true" : undefined}
      className={
        unstyled
          ? className
          : cn("ui-dropdown-menu__item ui-dropdown-menu__checkbox-item", className)
      }
    >
      <UIMenuItemIndicator className="ui-dropdown-menu__indicator" />
      {children}
    </UIMenuCheckboxItem>
  );
}

export type DropdownMenuRadioGroupProps = Omit<
  ComponentProps<typeof UIMenuRadioGroup>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function DropdownMenuRadioGroup({
  unstyled = false,
  className,
  ...props
}: DropdownMenuRadioGroupProps) {
  return (
    <UIMenuRadioGroup
      {...props}
      className={unstyled ? className : cn("ui-dropdown-menu__radio-group", className)}
    />
  );
}

export type DropdownMenuRadioItemProps = Omit<
  ComponentProps<typeof UIMenuRadioItem>,
  "className" | "children"
> & {
  inset?: boolean;
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function DropdownMenuRadioItem({
  inset,
  unstyled = false,
  className,
  children,
  closeOnSelect = true,
  ...props
}: DropdownMenuRadioItemProps) {
  return (
    <UIMenuRadioItem
      {...props}
      closeOnSelect={closeOnSelect}
      data-inset={inset ? "true" : undefined}
      className={
        unstyled ? className : cn("ui-dropdown-menu__item ui-dropdown-menu__radio-item", className)
      }
    >
      <UIMenuItemIndicator className="ui-dropdown-menu__indicator" />
      {children}
    </UIMenuRadioItem>
  );
}

export type DropdownMenuSeparatorProps = Omit<
  ComponentProps<typeof UIMenuSeparator>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
};

export function DropdownMenuSeparator({
  unstyled = false,
  className,
  ...props
}: DropdownMenuSeparatorProps) {
  return (
    <UIMenuSeparator
      {...props}
      className={unstyled ? className : cn("ui-dropdown-menu__separator", className)}
    />
  );
}

export type DropdownMenuShortcutProps = Omit<
  ComponentProps<typeof UIMenuShortcut>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function DropdownMenuShortcut({
  unstyled = false,
  className,
  ...props
}: DropdownMenuShortcutProps) {
  return (
    <UIMenuShortcut
      {...props}
      className={unstyled ? className : cn("ui-dropdown-menu__shortcut", className)}
    />
  );
}

export type DropdownMenuSubProps = Omit<ComponentProps<typeof UIMenuSub>, "children"> & {
  children?: ReactNode;
};

export function DropdownMenuSub(props: DropdownMenuSubProps) {
  return <UIMenuSub {...props} />;
}

export type DropdownMenuSubTriggerProps = Omit<
  ComponentProps<typeof UIMenuSubTrigger>,
  "className" | "children"
> & {
  inset?: boolean;
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function DropdownMenuSubTrigger({
  inset,
  unstyled = false,
  className,
  ...props
}: DropdownMenuSubTriggerProps) {
  return (
    <UIMenuSubTrigger
      {...props}
      data-inset={inset ? "true" : undefined}
      className={unstyled ? className : cn("ui-dropdown-menu__sub-trigger", className)}
    />
  );
}

export type DropdownMenuSubContentProps = Omit<
  ComponentProps<typeof UIMenuSubContent>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function DropdownMenuSubContent({
  unstyled = false,
  className,
  ...props
}: DropdownMenuSubContentProps) {
  return (
    <UIMenuSubContent
      {...props}
      className={unstyled ? className : cn("ui-dropdown-menu__sub-content", className)}
    />
  );
}
