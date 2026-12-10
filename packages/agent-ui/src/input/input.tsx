"use client";

import type { ComponentProps } from "react";
import { Input as UIInput } from "@ui-sdk/react/input";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/input/input.css";

export interface InputProps extends Omit<ComponentProps<typeof UIInput>, "className"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

/**
 * shadcn-shaped text input on the ui-sdk input behavior: controlled values,
 * change reasons, clear parts and Field wiring come from `@ui-sdk/react`.
 */
export function Input({ className, unstyled = false, ...props }: InputProps) {
  return <UIInput {...props} className={unstyled ? className : cn("ui-input", className)} />;
}
