"use client";

import type { JSX } from "@solidjs/web";
import { createContext, omit, useContext } from "solid-js";
import { Menubar as UIMenubar } from "@ui-sdk/solid/menubar";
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
} from "@ui-sdk/solid/menu";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/menubar/menubar.css";

export type MenubarVariant = "default" | "destructive";

export interface MenubarProps extends Omit<Parameters<typeof UIMenubar>[0], "class" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
}

type MenubarPortalDefaults = {
  container?: Parameters<typeof UIMenuContent>[0]["container"];
};

const MenubarPortalContext = createContext<MenubarPortalDefaults>({});

export interface MenubarPortalProps {
  /** Renders the menu popup into this element instead of in place. */
  container?: Parameters<typeof UIMenuContent>[0]["container"];
  children?: JSX.Element;
}

/**
 * shadcn-shaped menubar on the ui-sdk menubar behavior: one tab stop, arrow
 * keys between triggers and between open menus come from `@ui-sdk/solid`.
 */
export function Menubar(props: MenubarProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIMenubar {...rest} class={props.unstyled ? props.class : cn("ui-menubar", props.class)} />
  );
}

export function MenubarPortal(props: MenubarPortalProps): JSX.Element {
  return (
    <MenubarPortalContext value={{ container: props.container }}>
      {props.children}
    </MenubarPortalContext>
  );
}

export type MenubarMenuProps = Omit<Parameters<typeof UIMenu>[0], "children"> & {
  children?: JSX.Element;
};

export function MenubarMenu(props: MenubarMenuProps): JSX.Element {
  return <UIMenu {...props} />;
}

export type MenubarTriggerProps = Omit<
  Parameters<typeof UIMenuTrigger>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function MenubarTrigger(props: MenubarTriggerProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "children");
  return (
    <UIMenuTrigger
      {...rest}
      class={props.unstyled ? props.class : cn("ui-menubar__trigger", props.class)}
    >
      {props.children}
    </UIMenuTrigger>
  );
}

export type MenubarContentProps = Omit<
  Parameters<typeof UIMenuContent>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function MenubarContent(props: MenubarContentProps): JSX.Element {
  const defaults = useContext(MenubarPortalContext);
  const rest = omit(props, "class", "unstyled", "container");
  return (
    <UIMenuContent
      {...rest}
      container={props.container ?? defaults.container}
      class={props.unstyled ? props.class : cn("ui-menubar__content", props.class)}
    />
  );
}

export type MenubarGroupProps = Omit<Parameters<typeof UIMenuGroup>[0], "class" | "children"> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function MenubarGroup(props: MenubarGroupProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIMenuGroup
      {...rest}
      class={props.unstyled ? props.class : cn("ui-menubar__group", props.class)}
    />
  );
}

export type MenubarLabelProps = JSX.IntrinsicElements["div"] & {
  inset?: boolean;
  unstyled?: boolean;
  class?: string;
};

export function MenubarLabel(props: MenubarLabelProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "inset");
  return (
    <div
      {...rest}
      data-inset={props.inset ? "true" : undefined}
      class={props.unstyled ? props.class : cn("ui-menubar__label", props.class)}
    />
  );
}

export type MenubarItemProps = Omit<Parameters<typeof UIMenuItem>[0], "class" | "children"> & {
  variant?: MenubarVariant;
  inset?: boolean;
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function MenubarItem(props: MenubarItemProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "children", "variant", "inset");
  return (
    <UIMenuItem
      {...rest}
      destructive={(props.variant ?? "default") === "destructive"}
      data-variant={props.unstyled ? undefined : (props.variant ?? "default")}
      data-inset={props.inset ? "true" : undefined}
      class={props.unstyled ? props.class : cn("ui-menubar__item", props.class)}
    >
      {props.children}
    </UIMenuItem>
  );
}

export type MenubarCheckboxItemProps = Omit<
  Parameters<typeof UIMenuCheckboxItem>[0],
  "class" | "children"
> & {
  inset?: boolean;
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function MenubarCheckboxItem(props: MenubarCheckboxItemProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "children", "inset");
  return (
    <UIMenuCheckboxItem
      {...rest}
      data-inset={props.inset ? "true" : undefined}
      class={
        props.unstyled ? props.class : cn("ui-menubar__item ui-menubar__checkbox-item", props.class)
      }
    >
      <UIMenuItemIndicator class="ui-menubar__indicator" />
      {props.children}
    </UIMenuCheckboxItem>
  );
}

export type MenubarRadioGroupProps = Omit<
  Parameters<typeof UIMenuRadioGroup>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function MenubarRadioGroup(props: MenubarRadioGroupProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIMenuRadioGroup
      {...rest}
      class={props.unstyled ? props.class : cn("ui-menubar__radio-group", props.class)}
    />
  );
}

export type MenubarRadioItemProps = Omit<
  Parameters<typeof UIMenuRadioItem>[0],
  "class" | "children"
> & {
  inset?: boolean;
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function MenubarRadioItem(props: MenubarRadioItemProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "children", "inset");
  return (
    <UIMenuRadioItem
      {...rest}
      closeOnSelect={props.closeOnSelect ?? true}
      data-inset={props.inset ? "true" : undefined}
      class={
        props.unstyled ? props.class : cn("ui-menubar__item ui-menubar__radio-item", props.class)
      }
    >
      <UIMenuItemIndicator class="ui-menubar__indicator" />
      {props.children}
    </UIMenuRadioItem>
  );
}

export type MenubarSeparatorProps = Omit<
  Parameters<typeof UIMenuSeparator>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
};

export function MenubarSeparator(props: MenubarSeparatorProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIMenuSeparator
      {...rest}
      class={props.unstyled ? props.class : cn("ui-menubar__separator", props.class)}
    />
  );
}

export type MenubarShortcutProps = Omit<
  Parameters<typeof UIMenuShortcut>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function MenubarShortcut(props: MenubarShortcutProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIMenuShortcut
      {...rest}
      class={props.unstyled ? props.class : cn("ui-menubar__shortcut", props.class)}
    />
  );
}

export type MenubarSubProps = Omit<Parameters<typeof UIMenuSub>[0], "children"> & {
  children?: JSX.Element;
};

export function MenubarSub(props: MenubarSubProps): JSX.Element {
  return <UIMenuSub {...props} />;
}

export type MenubarSubTriggerProps = Omit<
  Parameters<typeof UIMenuSubTrigger>[0],
  "class" | "children"
> & {
  inset?: boolean;
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function MenubarSubTrigger(props: MenubarSubTriggerProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "inset");
  return (
    <UIMenuSubTrigger
      {...rest}
      data-inset={props.inset ? "true" : undefined}
      class={props.unstyled ? props.class : cn("ui-menubar__sub-trigger", props.class)}
    />
  );
}

export type MenubarSubContentProps = Omit<
  Parameters<typeof UIMenuSubContent>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function MenubarSubContent(props: MenubarSubContentProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIMenuSubContent
      {...rest}
      class={props.unstyled ? props.class : cn("ui-menubar__sub-content", props.class)}
    />
  );
}
