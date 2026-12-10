"use client";

import type { ComponentProps, ReactNode } from "react";
import {
  HoverCard as UIHoverCard,
  HoverCardContent as UIHoverCardContent,
  HoverCardTrigger as UIHoverCardTrigger,
} from "@ui-sdk/react/hover-card";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { asChildRender } from "../lib/slot";
import "@danzatsu/agent-ui-core/css/hover-card/hover-card.css";

export interface HoverCardProps extends Omit<ComponentProps<typeof UIHoverCard>, "children"> {
  children?: ReactNode;
}

/**
 * shadcn-shaped hover card on the ui-sdk hover-card behavior: hover and focus
 * delays, positioning and dismissal come from `@ui-sdk/react`.
 */
export function HoverCard(props: HoverCardProps) {
  return <UIHoverCard {...props} />;
}

export type HoverCardTriggerProps = Omit<
  ComponentProps<typeof UIHoverCardTrigger>,
  "className" | "children"
> & {
  asChild?: boolean;
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function HoverCardTrigger({
  asChild = false,
  unstyled = false,
  className,
  children,
  render,
  ...props
}: HoverCardTriggerProps) {
  const content = asChild ? {} : { children };
  return (
    <UIHoverCardTrigger
      {...props}
      {...content}
      render={asChild ? asChildRender(children) : render}
      className={unstyled ? className : cn("ui-hover-card__trigger", className)}
    />
  );
}

export type HoverCardContentProps = Omit<
  ComponentProps<typeof UIHoverCardContent>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function HoverCardContent({
  unstyled = false,
  className,
  align = "center",
  sideOffset = 4,
  ...props
}: HoverCardContentProps) {
  return (
    <UIHoverCardContent
      {...props}
      align={align}
      sideOffset={sideOffset}
      className={unstyled ? className : cn("ui-hover-card__content", className)}
    />
  );
}
