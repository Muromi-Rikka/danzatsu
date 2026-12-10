"use client";

import type { ComponentProps, ReactNode } from "react";
import { Switch as UISwitch, SwitchThumb as UISwitchThumb } from "@ui-sdk/react/switch";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/switch/switch.css";

type UISwitchProps = ComponentProps<typeof UISwitch>;

export type SwitchSize = "default" | "sm";

export interface SwitchProps extends Omit<UISwitchProps, "className" | "children"> {
  /** Control height; rendered as `data-size`. */
  size?: SwitchSize;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: ReactNode;
}

/**
 * shadcn-shaped switch: the ui-sdk control owns the native input and Space
 * handling; the thumb slides from the control's state attributes.
 */
export function Switch({
  size = "default",
  unstyled = false,
  className,
  children,
  ...props
}: SwitchProps) {
  const styled = !unstyled;
  return (
    <UISwitch
      {...props}
      data-size={styled ? size : undefined}
      className={styled ? cn("ui-switch", className) : className}
    >
      <UISwitchThumb className={styled ? cn("ui-switch__thumb") : undefined}>
        {children}
      </UISwitchThumb>
    </UISwitch>
  );
}
