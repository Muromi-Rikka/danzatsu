"use client";

import type { ComponentProps, ReactNode } from "react";
import {
  Radio as UIRadio,
  RadioGroup as UIRadioGroup,
  RadioIndicator as UIRadioIndicator,
} from "@ui-sdk/react/radio";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/radio-group/radio-group.css";

type UIRadioGroupProps = ComponentProps<typeof UIRadioGroup>;
type UIRadioProps = ComponentProps<typeof UIRadio>;

export interface RadioGroupProps extends Omit<UIRadioGroupProps, "className" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: ReactNode;
}

export interface RadioGroupItemProps extends Omit<UIRadioProps, "className" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  /** Merged into the indicator's class. */
  indicatorClassName?: string;
  children?: ReactNode;
}

/**
 * shadcn-shaped radio group. Arrow keys, the single tab stop and the form
 * input come from the ui-sdk group; each item is a ui-sdk radio with its dot.
 */
export function RadioGroup({ unstyled = false, className, children, ...props }: RadioGroupProps) {
  const styled = !unstyled;
  return (
    <UIRadioGroup {...props} className={styled ? cn("ui-radio-group", className) : className}>
      {children}
    </UIRadioGroup>
  );
}

export function RadioGroupItem({
  unstyled = false,
  className,
  indicatorClassName,
  children,
  ...props
}: RadioGroupItemProps) {
  const styled = !unstyled;
  return (
    <UIRadio {...props} className={styled ? cn("ui-radio-group__item", className) : className}>
      <UIRadioIndicator
        className={
          styled ? cn("ui-radio-group__indicator", indicatorClassName) : indicatorClassName
        }
      >
        {children}
      </UIRadioIndicator>
    </UIRadio>
  );
}
