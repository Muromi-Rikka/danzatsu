"use client";

import type { ComponentProps, ReactNode } from "react";
import {
  Tabs as UITabs,
  TabsList as UITabsList,
  TabsPanel as UITabsPanel,
  TabsTab as UITabsTab,
} from "@ui-sdk/react/tabs";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/tabs/tabs.css";

export type TabsListVariant = "default" | "line";

export interface TabsProps extends Omit<ComponentProps<typeof UITabs>, "className" | "children"> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

/**
 * shadcn-shaped tabs on the ui-sdk tabs behavior: roving focus, arrow-key
 * activation, and panel wiring come from `@ui-sdk/react`.
 */
export function Tabs({ unstyled = false, className, ...props }: TabsProps) {
  return <UITabs {...props} className={unstyled ? className : cn("ui-tabs", className)} />;
}

export interface TabsListProps extends Omit<
  ComponentProps<typeof UITabsList>,
  "className" | "children"
> {
  /** Visual treatment of the track; rendered as `data-variant`. */
  variant?: TabsListVariant;
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function TabsList({
  variant = "default",
  unstyled = false,
  className,
  ...props
}: TabsListProps) {
  return (
    <UITabsList
      {...props}
      data-variant={unstyled ? undefined : variant}
      className={unstyled ? className : cn("ui-tabs__list", className)}
    />
  );
}

export interface TabsTriggerProps extends Omit<
  ComponentProps<typeof UITabsTab>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function TabsTrigger({ unstyled = false, className, ...props }: TabsTriggerProps) {
  return (
    <UITabsTab {...props} className={unstyled ? className : cn("ui-tabs__trigger", className)} />
  );
}

export interface TabsContentProps extends Omit<
  ComponentProps<typeof UITabsPanel>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function TabsContent({ unstyled = false, className, ...props }: TabsContentProps) {
  return (
    <UITabsPanel {...props} className={unstyled ? className : cn("ui-tabs__content", className)} />
  );
}
