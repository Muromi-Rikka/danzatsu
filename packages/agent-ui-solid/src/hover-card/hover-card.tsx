"use client";

import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import {
  HoverCard as UIHoverCard,
  HoverCardContent as UIHoverCardContent,
  HoverCardTrigger as UIHoverCardTrigger,
} from "@ui-sdk/solid/hover-card";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/hover-card/hover-card.css";

export interface HoverCardProps extends Omit<Parameters<typeof UIHoverCard>[0], "children"> {
  children?: JSX.Element;
}

/**
 * shadcn-shaped hover card on the ui-sdk hover-card behavior: hover and focus
 * delays, positioning and dismissal come from `@ui-sdk/solid`.
 */
export function HoverCard(props: HoverCardProps): JSX.Element {
  return <UIHoverCard {...props} />;
}

export type HoverCardTriggerProps = Omit<
  Parameters<typeof UIHoverCardTrigger>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function HoverCardTrigger(props: HoverCardTriggerProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "children");
  return (
    <UIHoverCardTrigger
      {...rest}
      class={props.unstyled ? props.class : cn("ui-hover-card__trigger", props.class)}
    >
      {props.children}
    </UIHoverCardTrigger>
  );
}

export type HoverCardContentProps = Omit<
  Parameters<typeof UIHoverCardContent>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function HoverCardContent(props: HoverCardContentProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "children", "align", "sideOffset");
  return (
    <UIHoverCardContent
      {...rest}
      align={props.align ?? "center"}
      sideOffset={props.sideOffset ?? 4}
      class={props.unstyled ? props.class : cn("ui-hover-card__content", props.class)}
    >
      {props.children}
    </UIHoverCardContent>
  );
}
