"use client";

import type { ComponentProps, ReactNode } from "react";
import type { ChangeDetails } from "@ui-sdk/core";
import type { ListData, SelectValueChangeReason } from "@ui-sdk/react/select";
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
} from "@ui-sdk/react/select";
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
  children?: ReactNode;
}

/**
 * shadcn-shaped select on the ui-sdk select behavior: roving highlight in the
 * list, typeahead, and `aria-activedescendant` come from `@ui-sdk/react`.
 */
export function Select(props: SelectProps) {
  return <UISelect {...props} />;
}

export interface SelectTriggerProps extends Omit<
  ComponentProps<typeof UISelectTrigger>,
  "className" | "children"
> {
  /** Control height; rendered as `data-size`. */
  size?: SelectTriggerSize;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function SelectTrigger({
  size = "default",
  unstyled = false,
  className,
  children,
  ...props
}: SelectTriggerProps) {
  return (
    <UISelectTrigger
      {...props}
      data-size={unstyled ? undefined : size}
      className={unstyled ? className : cn("ui-select__trigger", className)}
    >
      {children}
    </UISelectTrigger>
  );
}

export interface SelectValueProps extends Omit<
  ComponentProps<typeof UISelectValue>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function SelectValue({ unstyled = false, className, ...props }: SelectValueProps) {
  return (
    <UISelectValue
      {...props}
      className={unstyled ? className : cn("ui-select__value", className)}
    />
  );
}

export interface SelectContentProps extends Omit<
  ComponentProps<typeof UISelectContent>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function SelectContent({
  unstyled = false,
  className,
  children,
  ...props
}: SelectContentProps) {
  return (
    <UISelectContent
      {...props}
      className={unstyled ? className : cn("ui-select__content", className)}
    >
      {children}
    </UISelectContent>
  );
}

export interface SelectGroupProps extends Omit<
  ComponentProps<typeof UISelectGroup>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function SelectGroup({ unstyled = false, className, ...props }: SelectGroupProps) {
  return (
    <UISelectGroup
      {...props}
      className={unstyled ? className : cn("ui-select__group", className)}
    />
  );
}

/** The heading of a group inside the list. */
export interface SelectLabelProps extends Omit<
  ComponentProps<typeof UISelectGroupLabel>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function SelectLabel({ unstyled = false, className, ...props }: SelectLabelProps) {
  return (
    <UISelectGroupLabel
      {...props}
      className={unstyled ? className : cn("ui-select__label", className)}
    />
  );
}

export interface SelectItemProps extends Omit<
  ComponentProps<typeof UISelectItem>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function SelectItem({ unstyled = false, className, children, ...props }: SelectItemProps) {
  return (
    <UISelectItem {...props} className={unstyled ? className : cn("ui-select__item", className)}>
      {children}
      <UISelectItemIndicator
        className={unstyled ? undefined : "ui-select__indicator"}
        aria-hidden="true"
      >
        <svg className="ui-select__check" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M5 13l4 4L19 7"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </UISelectItemIndicator>
    </UISelectItem>
  );
}

export interface SelectSeparatorProps extends Omit<
  ComponentProps<typeof UISelectSeparator>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
}

export function SelectSeparator({ unstyled = false, className, ...props }: SelectSeparatorProps) {
  return (
    <UISelectSeparator
      {...props}
      className={unstyled ? className : cn("ui-select__separator", className)}
    />
  );
}
