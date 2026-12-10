"use client";

import type { ComponentProps } from "react";
import { Label as UILabel } from "@ui-sdk/react/label";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/label/label.css";

export interface LabelProps extends Omit<ComponentProps<typeof UILabel>, "className"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

/**
 * shadcn-shaped label on the ui-sdk label behavior, which names any control
 * by `htmlFor` or wrapping.
 */
export function Label({ className, unstyled = false, ...props }: LabelProps) {
  return <UILabel {...props} className={unstyled ? className : cn("ui-label", className)} />;
}
