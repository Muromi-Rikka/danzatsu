"use client";

import { omit } from "solid-js";
import type { JSX } from "@solidjs/web";
import { Button as UIButton } from "@ui-sdk/solid/button";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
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

type UIButtonProps = Parameters<typeof UIButton>[0];

export interface ButtonProps extends Omit<UIButtonProps, "class"> {
  /** Visual treatment; rendered as `data-variant` for the stylesheet. */
  variant?: ButtonVariant;
  /** Control height and padding; rendered as `data-size`. */
  size?: ButtonSize;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

/**
 * shadcn-shaped button on the ui-sdk solid button behavior. Compose custom
 * tags through the `render` prop; Solid has no `asChild`.
 */
export function Button(props: ButtonProps): JSX.Element {
  const rest = omit(props, "variant", "size", "unstyled", "class");
  const styled = () => !props.unstyled;
  return (
    <UIButton
      {...rest}
      {...(styled()
        ? { "data-variant": props.variant ?? "default", "data-size": props.size ?? "default" }
        : {})}
      class={styled() ? cn("ui-button", props.class) : props.class}
    />
  );
}
