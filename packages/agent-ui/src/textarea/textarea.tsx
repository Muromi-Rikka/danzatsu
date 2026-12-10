"use client";

import type { ComponentProps } from "react";
import { Textarea as UITextarea } from "@ui-sdk/react/textarea";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/textarea/textarea.css";

export interface TextareaProps extends Omit<ComponentProps<typeof UITextarea>, "className"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

/**
 * shadcn-shaped multi-line field on the ui-sdk textarea behavior: controlled
 * values, change reasons and Field wiring come from `@ui-sdk/react`.
 */
export function Textarea({ className, unstyled = false, ...props }: TextareaProps) {
  return <UITextarea {...props} className={unstyled ? className : cn("ui-textarea", className)} />;
}
