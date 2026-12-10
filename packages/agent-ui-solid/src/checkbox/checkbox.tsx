"use client";

import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import {
  Checkbox as UICheckbox,
  CheckboxIndicator as UICheckboxIndicator,
} from "@ui-sdk/solid/checkbox";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/checkbox/checkbox.css";

type UICheckboxProps = Parameters<typeof UICheckbox>[0];

export interface CheckboxProps extends Omit<UICheckboxProps, "class" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
  /** Merged into the indicator's class. */
  indicatorClassName?: string;
  children?: JSX.Element;
}

/**
 * shadcn-shaped checkbox: the ui-sdk control handles the native input, Space
 * and the mixed state; the indicator is part of this component.
 */
export function Checkbox(props: CheckboxProps): JSX.Element {
  const rest = omit(props, "unstyled", "class", "indicatorClassName", "children");
  const styled = () => !props.unstyled;
  return (
    <UICheckbox {...rest} class={styled() ? cn("ui-checkbox", props.class) : props.class}>
      <UICheckboxIndicator
        class={
          styled()
            ? cn("ui-checkbox__indicator", props.indicatorClassName)
            : props.indicatorClassName
        }
      >
        {() => props.children}
      </UICheckboxIndicator>
    </UICheckbox>
  );
}
