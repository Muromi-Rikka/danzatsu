"use client";

import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import { Switch as UISwitch, SwitchThumb as UISwitchThumb } from "@ui-sdk/solid/switch";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/switch/switch.css";

type UISwitchProps = Parameters<typeof UISwitch>[0];

export type SwitchSize = "default" | "sm";

export interface SwitchProps extends Omit<UISwitchProps, "class" | "children"> {
  /** Control height; rendered as `data-size`. */
  size?: SwitchSize;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
  children?: JSX.Element;
}

/**
 * shadcn-shaped switch: the ui-sdk control owns the native input and Space
 * handling; the thumb slides from the control's state attributes.
 */
export function Switch(props: SwitchProps): JSX.Element {
  const rest = omit(props, "size", "unstyled", "class", "children");
  const styled = () => !props.unstyled;
  return (
    <UISwitch
      {...rest}
      data-size={styled() ? (props.size ?? "default") : undefined}
      class={styled() ? cn("ui-switch", props.class) : props.class}
    >
      <UISwitchThumb class={styled() ? cn("ui-switch__thumb") : undefined}>
        {() => props.children}
      </UISwitchThumb>
    </UISwitch>
  );
}
