"use client";

import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import type { ChangeDetails } from "@ui-sdk/core";
import type { ListData, SelectValueChangeReason } from "@ui-sdk/solid/select";
import {
  Select as UISelect,
  SelectContent as UISelectContent,
  SelectGroup as UISelectGroup,
  SelectGroupLabel as UISelectGroupLabel,
  SelectItem as UISelectItem,
  SelectItemIndicator as UISelectItemIndicator,
  SelectSeparator as UISelectSeparator,
  SelectTrigger as UISelectTrigger,
  SelectValue as UISelectValue,
} from "@ui-sdk/solid/select";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/select/select.css";

export type SelectTriggerSize = "default" | "sm";

export interface SelectProps {
  /** Single selection only; the multi-select form is out of scope. */
  multiple?: false;
  /** The selected value when controlled; `null` selects nothing. */
  value?: string | null;
  /** The value selected at first when uncontrolled. */
  defaultValue?: string | null;
  /** Runs when a person, a form reset or a controller changes the value. */
  onValueChange?: (value: string | null, details: ChangeDetails<SelectValueChangeReason>) => void;
  /** The options the popup lists, with their labels. */
  items?: ListData;
  /** Whether the popup is open when controlled. */
  open?: boolean;
  /** Whether the popup is open at first. */
  defaultOpen?: boolean;
  /** Runs when the popup opens or closes. */
  onOpenChange?: (open: boolean, details: ChangeDetails) => void;
  /** Prevents interaction. */
  disabled?: boolean;
  /** Requires a value before the form submits. */
  required?: boolean;
  /** The submitted field name. */
  name?: string;
  /** Renders the popup into this element. */
  container?: Element | DocumentFragment | null;
  children?: JSX.Element;
}

/**
 * shadcn-shaped select on the ui-sdk solid select behavior. The select root
 * renders no element of its own, so it takes no class.
 */
export function Select(props: SelectProps): JSX.Element {
  return <UISelect {...props} />;
}

type UITriggerProps = Parameters<typeof UISelectTrigger>[0];

export interface SelectTriggerProps extends Omit<UITriggerProps, "class"> {
  /** Control height; rendered as `data-size`. */
  size?: SelectTriggerSize;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  class?: string;
}

export function SelectTrigger(props: SelectTriggerProps): JSX.Element {
  const rest = omit(props, "size", "unstyled", "class");
  return (
    <UISelectTrigger
      {...rest}
      data-size={props.unstyled ? undefined : (props.size ?? "default")}
      class={props.unstyled ? props.class : cn("ui-select__trigger", props.class)}
    />
  );
}

type UIValueProps = Parameters<typeof UISelectValue>[0];

export interface SelectValueProps extends Omit<UIValueProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function SelectValue(props: SelectValueProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UISelectValue
      {...rest}
      class={props.unstyled ? props.class : cn("ui-select__value", props.class)}
    />
  );
}

type UIContentProps = Parameters<typeof UISelectContent>[0];

export interface SelectContentProps extends Omit<UIContentProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function SelectContent(props: SelectContentProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UISelectContent
      {...rest}
      class={props.unstyled ? props.class : cn("ui-select__content", props.class)}
    />
  );
}

type UIGroupProps = Parameters<typeof UISelectGroup>[0];

export interface SelectGroupProps extends Omit<UIGroupProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function SelectGroup(props: SelectGroupProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UISelectGroup
      {...rest}
      class={props.unstyled ? props.class : cn("ui-select__group", props.class)}
    />
  );
}

type UIGroupLabelProps = Parameters<typeof UISelectGroupLabel>[0];

/** The heading of a group inside the list. */
export interface SelectLabelProps extends Omit<UIGroupLabelProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function SelectLabel(props: SelectLabelProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UISelectGroupLabel
      {...rest}
      class={props.unstyled ? props.class : cn("ui-select__label", props.class)}
    />
  );
}

type UIItemProps = Parameters<typeof UISelectItem>[0];

export interface SelectItemProps extends Omit<UIItemProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function SelectItem(props: SelectItemProps): JSX.Element {
  const rest = omit(props, "unstyled", "class", "children");
  return (
    <UISelectItem
      {...rest}
      class={props.unstyled ? props.class : cn("ui-select__item", props.class)}
    >
      {props.children}
      <UISelectItemIndicator
        class={props.unstyled ? undefined : "ui-select__indicator"}
        aria-hidden="true"
      >
        <svg class="ui-select__check" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M5 13l4 4L19 7"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </UISelectItemIndicator>
    </UISelectItem>
  );
}

type UISeparatorProps = Parameters<typeof UISelectSeparator>[0];

export interface SelectSeparatorProps extends Omit<UISeparatorProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function SelectSeparator(props: SelectSeparatorProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UISelectSeparator
      {...rest}
      class={props.unstyled ? props.class : cn("ui-select__separator", props.class)}
    />
  );
}
