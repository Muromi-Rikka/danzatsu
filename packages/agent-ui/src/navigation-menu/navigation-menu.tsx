"use client";

import type { ComponentProps, ReactNode } from "react";
import {
  NavigationMenu as UINavigationMenu,
  NavigationMenuContent as UINavigationMenuContent,
  NavigationMenuIndicator as UINavigationMenuIndicator,
  NavigationMenuItem as UINavigationMenuItem,
  NavigationMenuLink as UINavigationMenuLink,
  NavigationMenuList as UINavigationMenuList,
  NavigationMenuTrigger as UINavigationMenuTrigger,
  NavigationMenuViewport as UINavigationMenuViewport,
} from "@ui-sdk/react/navigation-menu";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/navigation-menu/navigation-menu.css";

export interface NavigationMenuProps extends Omit<
  ComponentProps<typeof UINavigationMenu>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

/** shadcn-shaped navigation menu on the ui-sdk navigation-menu behavior. */
export function NavigationMenu({ unstyled = false, className, ...props }: NavigationMenuProps) {
  return (
    <UINavigationMenu
      {...props}
      className={unstyled ? className : cn("ui-navigation-menu", className)}
    />
  );
}

export interface NavigationMenuListProps extends Omit<
  ComponentProps<typeof UINavigationMenuList>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function NavigationMenuList({
  unstyled = false,
  className,
  ...props
}: NavigationMenuListProps) {
  return (
    <UINavigationMenuList
      {...props}
      className={unstyled ? className : cn("ui-navigation-menu__list", className)}
    />
  );
}

export interface NavigationMenuItemProps extends Omit<
  ComponentProps<typeof UINavigationMenuItem>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function NavigationMenuItem({
  unstyled = false,
  className,
  ...props
}: NavigationMenuItemProps) {
  return (
    <UINavigationMenuItem
      {...props}
      className={unstyled ? className : cn("ui-navigation-menu__item", className)}
    />
  );
}

export interface NavigationMenuTriggerProps extends Omit<
  ComponentProps<typeof UINavigationMenuTrigger>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function NavigationMenuTrigger({
  unstyled = false,
  className,
  ...props
}: NavigationMenuTriggerProps) {
  return (
    <UINavigationMenuTrigger
      {...props}
      className={unstyled ? className : cn("ui-navigation-menu__trigger", className)}
    />
  );
}

export interface NavigationMenuContentProps extends Omit<
  ComponentProps<typeof UINavigationMenuContent>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function NavigationMenuContent({
  unstyled = false,
  className,
  ...props
}: NavigationMenuContentProps) {
  return (
    <UINavigationMenuContent
      {...props}
      className={unstyled ? className : cn("ui-navigation-menu__content", className)}
    />
  );
}

export interface NavigationMenuLinkProps extends Omit<
  ComponentProps<typeof UINavigationMenuLink>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function NavigationMenuLink({
  unstyled = false,
  className,
  ...props
}: NavigationMenuLinkProps) {
  return (
    <UINavigationMenuLink
      {...props}
      className={unstyled ? className : cn("ui-navigation-menu__link", className)}
    />
  );
}

export interface NavigationMenuIndicatorProps extends Omit<
  ComponentProps<typeof UINavigationMenuIndicator>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
}

export function NavigationMenuIndicator({
  unstyled = false,
  className,
  ...props
}: NavigationMenuIndicatorProps) {
  return (
    <UINavigationMenuIndicator
      {...props}
      className={unstyled ? className : cn("ui-navigation-menu__indicator", className)}
    />
  );
}

export interface NavigationMenuViewportProps extends Omit<
  ComponentProps<typeof UINavigationMenuViewport>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
}

export function NavigationMenuViewport({
  unstyled = false,
  className,
  ...props
}: NavigationMenuViewportProps) {
  return (
    <UINavigationMenuViewport
      {...props}
      className={unstyled ? className : cn("ui-navigation-menu__viewport", className)}
    />
  );
}
