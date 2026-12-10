"use client";

import type { ComponentProps, ReactNode } from "react";
import {
  Checkbox as UICheckbox,
  CheckboxIndicator as UICheckboxIndicator,
} from "@ui-sdk/react/checkbox";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/checkbox/checkbox.css";

type UICheckboxProps = ComponentProps<typeof UICheckbox>;

export interface CheckboxProps extends Omit<UICheckboxProps, "className" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  /** Merged into the indicator's class. */
  indicatorClassName?: string;
  children?: ReactNode;
}

/**
 * shadcn-shaped checkbox: the ui-sdk control handles the native input, Space
 * and the mixed state; the indicator is part of this component.
 */
export function Checkbox({
  unstyled = false,
  className,
  indicatorClassName,
  children,
  ...props
}: CheckboxProps) {
  const styled = !unstyled;
  return (
    <UICheckbox {...props} className={styled ? cn("ui-checkbox", className) : className}>
      <UICheckboxIndicator
        className={styled ? cn("ui-checkbox__indicator", indicatorClassName) : indicatorClassName}
      >
        {children}
      </UICheckboxIndicator>
    </UICheckbox>
  );
}
