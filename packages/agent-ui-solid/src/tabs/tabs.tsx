"use client";

import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import {
  Tabs as UITabs,
  TabsList as UITabsList,
  TabsPanel as UITabsPanel,
  TabsTab as UITabsTab,
} from "@ui-sdk/solid/tabs";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/tabs/tabs.css";

export type TabsListVariant = "default" | "line";

type UITabsProps = Parameters<typeof UITabs>[0];

export interface TabsProps extends Omit<UITabsProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

/** shadcn-shaped tabs on the ui-sdk solid tabs behavior. */
export function Tabs(props: TabsProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return <UITabs {...rest} class={props.unstyled ? props.class : cn("ui-tabs", props.class)} />;
}

type UIListProps = Parameters<typeof UITabsList>[0];

export interface TabsListProps extends Omit<UIListProps, "class"> {
  /** Visual treatment of the track; rendered as `data-variant`. */
  variant?: TabsListVariant;
  unstyled?: boolean;
  class?: string;
}

export function TabsList(props: TabsListProps): JSX.Element {
  const rest = omit(props, "variant", "unstyled", "class");
  return (
    <UITabsList
      {...rest}
      data-variant={props.unstyled ? undefined : (props.variant ?? "default")}
      class={props.unstyled ? props.class : cn("ui-tabs__list", props.class)}
    />
  );
}

type UITabProps = Parameters<typeof UITabsTab>[0];

export interface TabsTriggerProps extends Omit<UITabProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function TabsTrigger(props: TabsTriggerProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UITabsTab
      {...rest}
      class={props.unstyled ? props.class : cn("ui-tabs__trigger", props.class)}
    />
  );
}

type UIPanelProps = Parameters<typeof UITabsPanel>[0];

export interface TabsContentProps extends Omit<UIPanelProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function TabsContent(props: TabsContentProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UITabsPanel
      {...rest}
      class={props.unstyled ? props.class : cn("ui-tabs__content", props.class)}
    />
  );
}
