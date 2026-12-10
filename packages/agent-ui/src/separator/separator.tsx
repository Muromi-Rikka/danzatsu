"use client";

import type { ComponentProps } from "react";
import { Separator as UISeparator } from "@ui-sdk/react/separator";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/separator/separator.css";

export interface SeparatorProps extends Omit<ComponentProps<typeof UISeparator>, "className"> {
  /** Which way the line runs; passed to the ui-sdk separator. */
  orientation?: "horizontal" | "vertical";
  /** Hides the separator from assistive technology when it is only visual. */
  decorative?: boolean;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

/**
 * shadcn-shaped separator on the ui-sdk separator behavior, which announces
 * the orientation and leaves the line out of the tab order.
 */
export function Separator({
  decorative = true,
  className,
  unstyled = false,
  ...props
}: SeparatorProps) {
  return (
    <UISeparator
      {...props}
      decorative={decorative}
      className={unstyled ? className : cn("ui-separator", className)}
    />
  );
}
