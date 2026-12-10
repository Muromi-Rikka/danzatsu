"use client";

import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import {
  NavigationMenu as UINavigationMenu,
  NavigationMenuContent as UINavigationMenuContent,
  NavigationMenuIndicator as UINavigationMenuIndicator,
  NavigationMenuItem as UINavigationMenuItem,
  NavigationMenuLink as UINavigationMenuLink,
  NavigationMenuList as UINavigationMenuList,
  NavigationMenuTrigger as UINavigationMenuTrigger,
  NavigationMenuViewport as UINavigationMenuViewport,
} from "@ui-sdk/solid/navigation-menu";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/navigation-menu/navigation-menu.css";

type UIRootProps = Parameters<typeof UINavigationMenu>[0];

export interface NavigationMenuProps extends Omit<UIRootProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

/** shadcn-shaped navigation menu on the ui-sdk solid navigation-menu behavior. */
export function NavigationMenu(props: NavigationMenuProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UINavigationMenu
      {...rest}
      class={props.unstyled ? props.class : cn("ui-navigation-menu", props.class)}
    />
  );
}

type UIListProps = Parameters<typeof UINavigationMenuList>[0];

export interface NavigationMenuListProps extends Omit<UIListProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function NavigationMenuList(props: NavigationMenuListProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UINavigationMenuList
      {...rest}
      class={props.unstyled ? props.class : cn("ui-navigation-menu__list", props.class)}
    />
  );
}

type UIItemProps = Parameters<typeof UINavigationMenuItem>[0];

export interface NavigationMenuItemProps extends Omit<UIItemProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function NavigationMenuItem(props: NavigationMenuItemProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UINavigationMenuItem
      {...rest}
      class={props.unstyled ? props.class : cn("ui-navigation-menu__item", props.class)}
    />
  );
}

type UITriggerProps = Parameters<typeof UINavigationMenuTrigger>[0];

export interface NavigationMenuTriggerProps extends Omit<UITriggerProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function NavigationMenuTrigger(props: NavigationMenuTriggerProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UINavigationMenuTrigger
      {...rest}
      class={props.unstyled ? props.class : cn("ui-navigation-menu__trigger", props.class)}
    />
  );
}

type UIContentProps = Parameters<typeof UINavigationMenuContent>[0];

export interface NavigationMenuContentProps extends Omit<UIContentProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function NavigationMenuContent(props: NavigationMenuContentProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UINavigationMenuContent
      {...rest}
      class={props.unstyled ? props.class : cn("ui-navigation-menu__content", props.class)}
    />
  );
}

type UILinkProps = Parameters<typeof UINavigationMenuLink>[0];

export interface NavigationMenuLinkProps extends Omit<UILinkProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function NavigationMenuLink(props: NavigationMenuLinkProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UINavigationMenuLink
      {...rest}
      class={props.unstyled ? props.class : cn("ui-navigation-menu__link", props.class)}
    />
  );
}

type UIIndicatorProps = Parameters<typeof UINavigationMenuIndicator>[0];

export interface NavigationMenuIndicatorProps extends Omit<UIIndicatorProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function NavigationMenuIndicator(props: NavigationMenuIndicatorProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UINavigationMenuIndicator
      {...rest}
      class={props.unstyled ? props.class : cn("ui-navigation-menu__indicator", props.class)}
    />
  );
}

type UIViewportProps = Parameters<typeof UINavigationMenuViewport>[0];

export interface NavigationMenuViewportProps extends Omit<UIViewportProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function NavigationMenuViewport(props: NavigationMenuViewportProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UINavigationMenuViewport
      {...rest}
      class={props.unstyled ? props.class : cn("ui-navigation-menu__viewport", props.class)}
    />
  );
}
