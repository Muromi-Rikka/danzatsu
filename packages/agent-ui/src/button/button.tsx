"use client";

import type { ComponentProps, ReactNode } from "react";
import { Button as UIButton } from "@ui-sdk/react/button";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { asChildRender } from "../lib/slot";
import "@danzatsu/agent-ui-core/css/button/button.css";

export type ButtonVariant = "default" | "secondary" | "destructive" | "outline" | "ghost" | "link";
export type ButtonSize =
  | "default"
  | "xs"
  | "sm"
  | "lg"
  | "icon"
  | "icon-xs"
  | "icon-sm"
  | "icon-lg";

export interface ButtonProps extends Omit<
  ComponentProps<typeof UIButton>,
  "className" | "children"
> {
  /** Visual treatment; rendered as `data-variant` for the stylesheet. */
  variant?: ButtonVariant;
  /** Control height and padding; rendered as `data-size`. */
  size?: ButtonSize;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merges the part's props into the single child element instead of a `<button>`. */
  asChild?: boolean;
  className?: string;
  children?: ReactNode;
}

/**
 * shadcn-shaped button on the ui-sdk button behavior: pending state, disabled
 * focus handling, and `render`-based composition come from `@ui-sdk/react`.
 */
export function Button({
  variant = "default",
  size = "default",
  unstyled = false,
  asChild = false,
  className,
  children,
  render,
  ...props
}: ButtonProps) {
  const styled = !unstyled;
  const content = asChild ? {} : { children };
  return (
    <UIButton
      {...props}
      {...content}
      {...(styled ? { "data-variant": variant, "data-size": size } : {})}
      className={styled ? cn("ui-button", className) : className}
      render={asChild ? asChildRender(children) : render}
    />
  );
}
