"use client";

import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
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
} from "@ui-sdk/solid/menu";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/context-menu/context-menu.css";

export type ContextMenuVariant = "default" | "destructive";

export interface ContextMenuProps extends Omit<Parameters<typeof UIMenu>[0], "children"> {
  children?: JSX.Element;
}

/**
 * shadcn-shaped context menu on the ui-sdk menu behavior: a right-click opens
 * it at the pointer, and keyboard, dismissal and focus return come from
 * `@ui-sdk/solid`.
 */
export function ContextMenu(props: ContextMenuProps): JSX.Element {
  return <UIMenu {...props} />;
}

export type ContextMenuTriggerProps = Omit<
  Parameters<typeof UIMenuContextTrigger>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function ContextMenuTrigger(props: ContextMenuTriggerProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "children");
  return (
    <UIMenuContextTrigger
      {...rest}
      class={props.unstyled ? props.class : cn("ui-context-menu__trigger", props.class)}
    >
      {props.children}
    </UIMenuContextTrigger>
  );
}

export type ContextMenuContentProps = Omit<
  Parameters<typeof UIMenuContent>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function ContextMenuContent(props: ContextMenuContentProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIMenuContent
      {...rest}
      class={props.unstyled ? props.class : cn("ui-context-menu__content", props.class)}
    />
  );
}

export type ContextMenuGroupProps = Omit<
  Parameters<typeof UIMenuGroup>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function ContextMenuGroup(props: ContextMenuGroupProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIMenuGroup
      {...rest}
      class={props.unstyled ? props.class : cn("ui-context-menu__group", props.class)}
    />
  );
}

export type ContextMenuLabelProps = JSX.IntrinsicElements["div"] & {
  /** Indents the label to line up with items that carry an icon. */
  inset?: boolean;
  unstyled?: boolean;
  class?: string;
};

export function ContextMenuLabel(props: ContextMenuLabelProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "inset");
  return (
    <div
      {...rest}
      data-inset={props.inset ? "true" : undefined}
      class={props.unstyled ? props.class : cn("ui-context-menu__label", props.class)}
    />
  );
}

export type ContextMenuItemProps = Omit<Parameters<typeof UIMenuItem>[0], "class" | "children"> & {
  variant?: ContextMenuVariant;
  inset?: boolean;
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function ContextMenuItem(props: ContextMenuItemProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "children", "variant", "inset");
  return (
    <UIMenuItem
      {...rest}
      destructive={(props.variant ?? "default") === "destructive"}
      data-variant={props.unstyled ? undefined : (props.variant ?? "default")}
      data-inset={props.inset ? "true" : undefined}
      class={props.unstyled ? props.class : cn("ui-context-menu__item", props.class)}
    >
      {props.children}
    </UIMenuItem>
  );
}

export type ContextMenuCheckboxItemProps = Omit<
  Parameters<typeof UIMenuCheckboxItem>[0],
  "class" | "children"
> & {
  inset?: boolean;
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function ContextMenuCheckboxItem(props: ContextMenuCheckboxItemProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "children", "inset");
  return (
    <UIMenuCheckboxItem
      {...rest}
      data-inset={props.inset ? "true" : undefined}
      class={
        props.unstyled
          ? props.class
          : cn("ui-context-menu__item ui-context-menu__checkbox-item", props.class)
      }
    >
      <UIMenuItemIndicator class="ui-context-menu__indicator" />
      {props.children}
    </UIMenuCheckboxItem>
  );
}

export type ContextMenuRadioGroupProps = Omit<
  Parameters<typeof UIMenuRadioGroup>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function ContextMenuRadioGroup(props: ContextMenuRadioGroupProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIMenuRadioGroup
      {...rest}
      class={props.unstyled ? props.class : cn("ui-context-menu__radio-group", props.class)}
    />
  );
}

export type ContextMenuRadioItemProps = Omit<
  Parameters<typeof UIMenuRadioItem>[0],
  "class" | "children"
> & {
  inset?: boolean;
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function ContextMenuRadioItem(props: ContextMenuRadioItemProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "children", "inset");
  return (
    <UIMenuRadioItem
      {...rest}
      closeOnSelect={props.closeOnSelect ?? true}
      data-inset={props.inset ? "true" : undefined}
      class={
        props.unstyled
          ? props.class
          : cn("ui-context-menu__item ui-context-menu__radio-item", props.class)
      }
    >
      <UIMenuItemIndicator class="ui-context-menu__indicator" />
      {props.children}
    </UIMenuRadioItem>
  );
}

export type ContextMenuSeparatorProps = Omit<
  Parameters<typeof UIMenuSeparator>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
};

export function ContextMenuSeparator(props: ContextMenuSeparatorProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIMenuSeparator
      {...rest}
      class={props.unstyled ? props.class : cn("ui-context-menu__separator", props.class)}
    />
  );
}

export type ContextMenuShortcutProps = Omit<
  Parameters<typeof UIMenuShortcut>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function ContextMenuShortcut(props: ContextMenuShortcutProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIMenuShortcut
      {...rest}
      class={props.unstyled ? props.class : cn("ui-context-menu__shortcut", props.class)}
    />
  );
}

export type ContextMenuSubProps = Omit<Parameters<typeof UIMenuSub>[0], "children"> & {
  children?: JSX.Element;
};

export function ContextMenuSub(props: ContextMenuSubProps): JSX.Element {
  return <UIMenuSub {...props} />;
}

export type ContextMenuSubTriggerProps = Omit<
  Parameters<typeof UIMenuSubTrigger>[0],
  "class" | "children"
> & {
  inset?: boolean;
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function ContextMenuSubTrigger(props: ContextMenuSubTriggerProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "inset");
  return (
    <UIMenuSubTrigger
      {...rest}
      data-inset={props.inset ? "true" : undefined}
      class={props.unstyled ? props.class : cn("ui-context-menu__sub-trigger", props.class)}
    />
  );
}

export type ContextMenuSubContentProps = Omit<
  Parameters<typeof UIMenuSubContent>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function ContextMenuSubContent(props: ContextMenuSubContentProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIMenuSubContent
      {...rest}
      class={props.unstyled ? props.class : cn("ui-context-menu__sub-content", props.class)}
    />
  );
}
