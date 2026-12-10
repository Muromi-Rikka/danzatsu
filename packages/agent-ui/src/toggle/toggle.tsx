"use client";

import type { ComponentProps, ReactNode } from "react";
import { Toggle as UIToggle } from "@ui-sdk/react/toggle";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/toggle/toggle.css";

type UIToggleProps = ComponentProps<typeof UIToggle>;

export type ToggleVariant = "default" | "outline";
export type ToggleSize = "default" | "sm" | "lg";

export interface ToggleProps extends Omit<UIToggleProps, "className" | "children"> {
  /** Visual treatment; rendered as `data-variant`. */
  variant?: ToggleVariant;
  /** Control height; rendered as `data-size`. */
  size?: ToggleSize;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: ReactNode;
}

/**
 * shadcn-shaped toggle. The pressed state, Space/Enter and the button role
 * come from the ui-sdk toggle.
 */
export function Toggle({
  variant = "default",
  size = "default",
  unstyled = false,
  className,
  ...props
}: ToggleProps) {
  const styled = !unstyled;
  return (
    <UIToggle
      {...props}
      data-variant={styled ? variant : undefined}
      data-size={styled ? size : undefined}
      className={styled ? cn("ui-toggle", className) : className}
    />
  );
}
