"use client";

import { omit } from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/badge/badge.css";

export type BadgeVariant = "default" | "secondary" | "destructive" | "outline" | "ghost" | "link";

export interface BadgeProps extends Omit<JSX.HTMLAttributes<HTMLSpanElement>, "class"> {
  /** Visual treatment; rendered as `data-variant` for the stylesheet. */
  variant?: BadgeVariant;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

/**
 * shadcn-shaped badge: a compact label for status, counts and categories.
 */
export function Badge(props: BadgeProps): JSX.Element {
  const rest = omit(props, "variant", "unstyled", "class");
  return (
    <span
      {...rest}
      data-variant={props.unstyled ? undefined : (props.variant ?? "default")}
      class={props.unstyled ? props.class : cn("ui-badge", props.class)}
    />
  );
}
