"use client";

import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import { Toggle as UIToggle } from "@ui-sdk/solid/toggle";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/toggle/toggle.css";

type UIToggleProps = Parameters<typeof UIToggle>[0];

export type ToggleVariant = "default" | "outline";
export type ToggleSize = "default" | "sm" | "lg";

export interface ToggleProps extends Omit<UIToggleProps, "class" | "children"> {
  /** Visual treatment; rendered as `data-variant`. */
  variant?: ToggleVariant;
  /** Control height; rendered as `data-size`. */
  size?: ToggleSize;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
  children?: JSX.Element;
}

/**
 * shadcn-shaped toggle. The pressed state, Space/Enter and the button role
 * come from the ui-sdk toggle.
 */
export function Toggle(props: ToggleProps): JSX.Element {
  const rest = omit(props, "variant", "size", "unstyled", "class");
  const styled = () => !props.unstyled;
  return (
    <UIToggle
      {...rest}
      data-variant={styled() ? (props.variant ?? "default") : undefined}
      data-size={styled() ? (props.size ?? "default") : undefined}
      class={styled() ? cn("ui-toggle", props.class) : props.class}
    />
  );
}
