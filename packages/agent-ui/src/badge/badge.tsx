"use client";

import type { ComponentProps } from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/badge/badge.css";

export type BadgeVariant = "default" | "secondary" | "destructive" | "outline" | "ghost" | "link";

export interface BadgeProps extends Omit<ComponentProps<"span">, "className"> {
  /** Visual treatment; rendered as `data-variant` for the stylesheet. */
  variant?: BadgeVariant;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

/**
 * shadcn-shaped badge: a compact label for status, counts and categories.
 */
export function Badge({ variant = "default", unstyled = false, className, ...props }: BadgeProps) {
  return (
    <span
      {...props}
      data-variant={unstyled ? undefined : variant}
      className={unstyled ? className : cn("ui-badge", className)}
    />
  );
}
