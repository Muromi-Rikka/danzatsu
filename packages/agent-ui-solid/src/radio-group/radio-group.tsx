"use client";

import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import {
  Radio as UIRadio,
  RadioGroup as UIRadioGroup,
  RadioIndicator as UIRadioIndicator,
} from "@ui-sdk/solid/radio";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/radio-group/radio-group.css";

type UIRadioGroupProps = Parameters<typeof UIRadioGroup>[0];
type UIRadioProps = Parameters<typeof UIRadio>[0];

export interface RadioGroupProps extends Omit<UIRadioGroupProps, "class" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
  children?: JSX.Element;
}

export interface RadioGroupItemProps extends Omit<UIRadioProps, "class" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
  /** Merged into the indicator's class. */
  indicatorClassName?: string;
  children?: JSX.Element;
}

/**
 * shadcn-shaped radio group. Arrow keys, the single tab stop and the form
 * input come from the ui-sdk group; each item is a ui-sdk radio with its dot.
 */
export function RadioGroup(props: RadioGroupProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  const styled = () => !props.unstyled;
  return (
    <UIRadioGroup {...rest} class={styled() ? cn("ui-radio-group", props.class) : props.class} />
  );
}

export function RadioGroupItem(props: RadioGroupItemProps): JSX.Element {
  const rest = omit(props, "unstyled", "class", "indicatorClassName", "children");
  const styled = () => !props.unstyled;
  return (
    <UIRadio {...rest} class={styled() ? cn("ui-radio-group__item", props.class) : props.class}>
      <UIRadioIndicator
        class={
          styled()
            ? cn("ui-radio-group__indicator", props.indicatorClassName)
            : props.indicatorClassName
        }
      >
        {() => props.children}
      </UIRadioIndicator>
    </UIRadio>
  );
}
