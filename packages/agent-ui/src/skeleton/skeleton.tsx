"use client";

import type { ComponentProps } from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/skeleton/skeleton.css";

export interface SkeletonProps extends Omit<ComponentProps<"div">, "className"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

/**
 * shadcn-shaped loading placeholder: a pulsing block, hidden from assistive
 * technology while it has no content of its own.
 */
export function Skeleton({ unstyled = false, className, children, ...props }: SkeletonProps) {
  return (
    <div
      {...props}
      aria-hidden={props["aria-hidden"] ?? (children ? undefined : true)}
      className={unstyled ? className : cn("ui-skeleton", className)}
    >
      {children}
    </div>
  );
}
