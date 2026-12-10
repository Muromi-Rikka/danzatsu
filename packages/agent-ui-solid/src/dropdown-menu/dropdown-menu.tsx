"use client";

import type { JSX } from "@solidjs/web";
import { createContext, omit, useContext } from "solid-js";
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
import "@danzatsu/agent-ui-core/css/dropdown-menu/dropdown-menu.css";

export type DropdownMenuVariant = "default" | "destructive";

export interface DropdownMenuProps extends Omit<Parameters<typeof UIMenu>[0], "children"> {
  children?: JSX.Element;
}

type DropdownMenuPortalDefaults = {
  container?: Parameters<typeof UIMenuContent>[0]["container"];
};

const DropdownMenuPortalContext = createContext<DropdownMenuPortalDefaults>({});

export interface DropdownMenuPortalProps {
  /** Renders the menu popup into this element instead of in place. */
  container?: Parameters<typeof UIMenuContent>[0]["container"];
  children?: JSX.Element;
}

/**
 * shadcn-shaped dropdown menu on the ui-sdk menu behavior: focus, arrow keys,
 * typeahead, dismissal and focus return come from `@ui-sdk/solid`.
 */
export function DropdownMenu(props: DropdownMenuProps): JSX.Element {
  return <UIMenu {...props} />;
}

export function DropdownMenuPortal(props: DropdownMenuPortalProps): JSX.Element {
  return (
    <DropdownMenuPortalContext value={{ container: props.container }}>
      {props.children}
    </DropdownMenuPortalContext>
  );
}

export type DropdownMenuTriggerProps = Omit<
  Parameters<typeof UIMenuTrigger>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function DropdownMenuTrigger(props: DropdownMenuTriggerProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "children");
  return (
    <UIMenuTrigger
      {...rest}
      class={props.unstyled ? props.class : cn("ui-dropdown-menu__trigger", props.class)}
    >
      {props.children}
    </UIMenuTrigger>
  );
}

export type DropdownMenuContentProps = Omit<
  Parameters<typeof UIMenuContent>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function DropdownMenuContent(props: DropdownMenuContentProps): JSX.Element {
  const defaults = useContext(DropdownMenuPortalContext);
  const rest = omit(props, "class", "unstyled", "children", "container", "sideOffset");
  return (
    <UIMenuContent
      {...rest}
      sideOffset={props.sideOffset ?? 4}
      container={props.container ?? defaults.container}
      class={props.unstyled ? props.class : cn("ui-dropdown-menu__content", props.class)}
    >
      {props.children}
    </UIMenuContent>
  );
}

export type DropdownMenuGroupProps = Omit<
  Parameters<typeof UIMenuGroup>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function DropdownMenuGroup(props: DropdownMenuGroupProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIMenuGroup
      {...rest}
      class={props.unstyled ? props.class : cn("ui-dropdown-menu__group", props.class)}
    />
  );
}

export type DropdownMenuLabelProps = JSX.IntrinsicElements["div"] & {
  /** Indents the label to line up with items that carry an icon. */
  inset?: boolean;
  unstyled?: boolean;
  class?: string;
};

export function DropdownMenuLabel(props: DropdownMenuLabelProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "inset");
  return (
    <div
      {...rest}
      data-inset={props.inset ? "true" : undefined}
      class={props.unstyled ? props.class : cn("ui-dropdown-menu__label", props.class)}
    />
  );
}

export type DropdownMenuItemProps = Omit<Parameters<typeof UIMenuItem>[0], "class" | "children"> & {
  variant?: DropdownMenuVariant;
  inset?: boolean;
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function DropdownMenuItem(props: DropdownMenuItemProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "children", "variant", "inset");
  return (
    <UIMenuItem
      {...rest}
      destructive={(props.variant ?? "default") === "destructive"}
      data-variant={props.unstyled ? undefined : (props.variant ?? "default")}
      data-inset={props.inset ? "true" : undefined}
      class={props.unstyled ? props.class : cn("ui-dropdown-menu__item", props.class)}
    >
      {props.children}
    </UIMenuItem>
  );
}

export type DropdownMenuCheckboxItemProps = Omit<
  Parameters<typeof UIMenuCheckboxItem>[0],
  "class" | "children"
> & {
  inset?: boolean;
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function DropdownMenuCheckboxItem(props: DropdownMenuCheckboxItemProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "children", "inset");
  return (
    <UIMenuCheckboxItem
      {...rest}
      data-inset={props.inset ? "true" : undefined}
      class={
        props.unstyled
          ? props.class
          : cn("ui-dropdown-menu__item ui-dropdown-menu__checkbox-item", props.class)
      }
    >
      <UIMenuItemIndicator class="ui-dropdown-menu__indicator" />
      {props.children}
    </UIMenuCheckboxItem>
  );
}

export type DropdownMenuRadioGroupProps = Omit<
  Parameters<typeof UIMenuRadioGroup>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function DropdownMenuRadioGroup(props: DropdownMenuRadioGroupProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIMenuRadioGroup
      {...rest}
      class={props.unstyled ? props.class : cn("ui-dropdown-menu__radio-group", props.class)}
    />
  );
}

export type DropdownMenuRadioItemProps = Omit<
  Parameters<typeof UIMenuRadioItem>[0],
  "class" | "children"
> & {
  inset?: boolean;
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function DropdownMenuRadioItem(props: DropdownMenuRadioItemProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "children", "inset");
  return (
    <UIMenuRadioItem
      {...rest}
      closeOnSelect={props.closeOnSelect ?? true}
      data-inset={props.inset ? "true" : undefined}
      class={
        props.unstyled
          ? props.class
          : cn("ui-dropdown-menu__item ui-dropdown-menu__radio-item", props.class)
      }
    >
      <UIMenuItemIndicator class="ui-dropdown-menu__indicator" />
      {props.children}
    </UIMenuRadioItem>
  );
}

export type DropdownMenuSeparatorProps = Omit<
  Parameters<typeof UIMenuSeparator>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
};

export function DropdownMenuSeparator(props: DropdownMenuSeparatorProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIMenuSeparator
      {...rest}
      class={props.unstyled ? props.class : cn("ui-dropdown-menu__separator", props.class)}
    />
  );
}

export type DropdownMenuShortcutProps = Omit<
  Parameters<typeof UIMenuShortcut>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function DropdownMenuShortcut(props: DropdownMenuShortcutProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIMenuShortcut
      {...rest}
      class={props.unstyled ? props.class : cn("ui-dropdown-menu__shortcut", props.class)}
    />
  );
}

export type DropdownMenuSubProps = Omit<Parameters<typeof UIMenuSub>[0], "children"> & {
  children?: JSX.Element;
};

export function DropdownMenuSub(props: DropdownMenuSubProps): JSX.Element {
  return <UIMenuSub {...props} />;
}

export type DropdownMenuSubTriggerProps = Omit<
  Parameters<typeof UIMenuSubTrigger>[0],
  "class" | "children"
> & {
  inset?: boolean;
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function DropdownMenuSubTrigger(props: DropdownMenuSubTriggerProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "inset");
  return (
    <UIMenuSubTrigger
      {...rest}
      data-inset={props.inset ? "true" : undefined}
      class={props.unstyled ? props.class : cn("ui-dropdown-menu__sub-trigger", props.class)}
    />
  );
}

export type DropdownMenuSubContentProps = Omit<
  Parameters<typeof UIMenuSubContent>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function DropdownMenuSubContent(props: DropdownMenuSubContentProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIMenuSubContent
      {...rest}
      class={props.unstyled ? props.class : cn("ui-dropdown-menu__sub-content", props.class)}
    />
  );
}
