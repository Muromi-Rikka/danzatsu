"use client";

import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import {
  Collapsible as UICollapsible,
  CollapsiblePanel as UICollapsiblePanel,
  CollapsibleTrigger as UICollapsibleTrigger,
} from "@ui-sdk/solid/collapsible";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/collapsible/collapsible.css";

type UICollapsibleProps = Parameters<typeof UICollapsible>[0];

export interface CollapsibleProps extends Omit<UICollapsibleProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

/** shadcn-shaped collapsible on the ui-sdk solid collapsible behavior. */
export function Collapsible(props: CollapsibleProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UICollapsible
      {...rest}
      class={props.unstyled ? props.class : cn("ui-collapsible", props.class)}
    />
  );
}

type UITriggerProps = Parameters<typeof UICollapsibleTrigger>[0];

export interface CollapsibleTriggerProps extends Omit<UITriggerProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function CollapsibleTrigger(props: CollapsibleTriggerProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UICollapsibleTrigger
      {...rest}
      class={props.unstyled ? props.class : cn("ui-collapsible__trigger", props.class)}
    />
  );
}

type UIPanelProps = Parameters<typeof UICollapsiblePanel>[0];

export interface CollapsibleContentProps extends Omit<UIPanelProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function CollapsibleContent(props: CollapsibleContentProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UICollapsiblePanel
      {...rest}
      class={props.unstyled ? props.class : cn("ui-collapsible__content", props.class)}
    />
  );
}
