"use client";

import type { ComponentProps, ReactNode } from "react";
import type { ComboboxOptions } from "@ui-sdk/react/combobox";
import {
  Combobox as UICombobox,
  ComboboxChip as UIComboboxChip,
  ComboboxChipRemove as UIComboboxChipRemove,
  ComboboxChips as UIComboboxChips,
  ComboboxContent as UIComboboxContent,
  ComboboxEmpty as UIComboboxEmpty,
  ComboboxGroup as UIComboboxGroup,
  ComboboxGroupLabel as UIComboboxGroupLabel,
  ComboboxInput as UIComboboxInput,
  ComboboxItem as UIComboboxItem,
  ComboboxItemIndicator as UIComboboxItemIndicator,
  ComboboxList as UIComboboxList,
  ComboboxSeparator as UIComboboxSeparator,
  ComboboxTrigger as UIComboboxTrigger,
  ComboboxValue as UIComboboxValue,
} from "@ui-sdk/react/combobox";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/combobox/combobox.css";

type OptionsOf<T> = Pick<T, keyof T>;

const ComboboxRoot = UICombobox<string, boolean>;

export interface ComboboxProps extends OptionsOf<ComboboxOptions<string, boolean>> {
  children?: ReactNode;
  /** Controlled text in the search field. */
  inputValue?: string;
  /** Runs when the search field's text changes. */
  onInputValueChange?: (value: string) => void;
}

/**
 * shadcn-shaped combobox on the ui-sdk combobox behavior: filtered listbox,
 * keyboard selection, and chips for `multiple`.
 */
export function Combobox({ inputValue, onInputValueChange, ...props }: ComboboxProps) {
  const query = inputValue === undefined ? {} : { query: inputValue };
  const onQueryChange = onInputValueChange
    ? { onQueryChange: (value: string) => onInputValueChange(value) }
    : {};
  return <ComboboxRoot {...props} {...query} {...onQueryChange} />;
}

export interface ComboboxInputProps extends Omit<
  ComponentProps<typeof UIComboboxInput>,
  "className"
> {
  unstyled?: boolean;
  className?: string;
}

export function ComboboxInput({ unstyled = false, className, ...props }: ComboboxInputProps) {
  return (
    <UIComboboxInput
      {...props}
      className={unstyled ? className : cn("ui-combobox__input", className)}
    />
  );
}

export interface ComboboxTriggerProps extends Omit<
  ComponentProps<typeof UIComboboxTrigger>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function ComboboxTrigger({ unstyled = false, className, ...props }: ComboboxTriggerProps) {
  return (
    <UIComboboxTrigger
      {...props}
      className={unstyled ? className : cn("ui-combobox__trigger", className)}
    />
  );
}

export interface ComboboxContentProps extends Omit<
  ComponentProps<typeof UIComboboxContent>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function ComboboxContent({
  unstyled = false,
  className,
  children,
  ...props
}: ComboboxContentProps) {
  return (
    <UIComboboxContent
      {...props}
      className={unstyled ? className : cn("ui-combobox__content", className)}
    >
      {children}
    </UIComboboxContent>
  );
}

export interface ComboboxListProps extends Omit<
  ComponentProps<typeof UIComboboxList>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function ComboboxList({
  unstyled = false,
  className,
  children,
  ...props
}: ComboboxListProps) {
  return (
    <UIComboboxList
      {...props}
      className={unstyled ? className : cn("ui-combobox__list", className)}
    >
      {children}
    </UIComboboxList>
  );
}

export interface ComboboxItemProps extends Omit<
  ComponentProps<typeof UIComboboxItem>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function ComboboxItem({
  unstyled = false,
  className,
  children,
  ...props
}: ComboboxItemProps) {
  return (
    <UIComboboxItem
      {...props}
      className={unstyled ? className : cn("ui-combobox__item", className)}
    >
      {children}
      <UIComboboxItemIndicator
        className={unstyled ? undefined : "ui-combobox__indicator"}
        aria-hidden="true"
      >
        <svg className="ui-combobox__check" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M5 13l4 4L19 7"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </UIComboboxItemIndicator>
    </UIComboboxItem>
  );
}

export interface ComboboxGroupProps extends Omit<
  ComponentProps<typeof UIComboboxGroup>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function ComboboxGroup({ unstyled = false, className, ...props }: ComboboxGroupProps) {
  return (
    <UIComboboxGroup
      {...props}
      className={unstyled ? className : cn("ui-combobox__group", className)}
    />
  );
}

/** The heading of a group inside the list. */
export interface ComboboxLabelProps extends Omit<
  ComponentProps<typeof UIComboboxGroupLabel>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function ComboboxLabel({ unstyled = false, className, ...props }: ComboboxLabelProps) {
  return (
    <UIComboboxGroupLabel
      {...props}
      className={unstyled ? className : cn("ui-combobox__label", className)}
    />
  );
}

export interface ComboboxEmptyProps extends Omit<
  ComponentProps<typeof UIComboboxEmpty>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function ComboboxEmpty({
  unstyled = false,
  className,
  children,
  ...props
}: ComboboxEmptyProps) {
  return (
    <UIComboboxEmpty
      {...props}
      className={unstyled ? className : cn("ui-combobox__empty", className)}
    >
      {children}
    </UIComboboxEmpty>
  );
}

export interface ComboboxSeparatorProps extends Omit<
  ComponentProps<typeof UIComboboxSeparator>,
  "className"
> {
  unstyled?: boolean;
  className?: string;
}

export function ComboboxSeparator({
  unstyled = false,
  className,
  ...props
}: ComboboxSeparatorProps) {
  return (
    <UIComboboxSeparator
      {...props}
      className={unstyled ? className : cn("ui-combobox__separator", className)}
    />
  );
}

export interface ComboboxChipsProps extends Omit<
  ComponentProps<typeof UIComboboxChips>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function ComboboxChips({ unstyled = false, className, ...props }: ComboboxChipsProps) {
  return (
    <UIComboboxChips
      {...props}
      className={unstyled ? className : cn("ui-combobox__chips", className)}
    />
  );
}

export interface ComboboxChipProps extends Omit<
  ComponentProps<typeof UIComboboxChip>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  /** Shows a button that removes this value. */
  showRemove?: boolean;
  children?: ReactNode;
}

export function ComboboxChip({
  unstyled = false,
  className,
  showRemove = true,
  children,
  ...props
}: ComboboxChipProps) {
  return (
    <UIComboboxChip
      {...props}
      className={unstyled ? className : cn("ui-combobox__chip", className)}
    >
      {children}
      {showRemove && (
        <UIComboboxChipRemove
          className={unstyled ? undefined : "ui-combobox__chip-remove"}
          aria-label="Remove"
        >
          <span aria-hidden="true">×</span>
        </UIComboboxChipRemove>
      )}
    </UIComboboxChip>
  );
}

/** The search field inside `ComboboxChips`, for multiple values. */
export interface ComboboxChipsInputProps extends Omit<
  ComponentProps<typeof UIComboboxInput>,
  "className"
> {
  unstyled?: boolean;
  className?: string;
}

export function ComboboxChipsInput({
  unstyled = false,
  className,
  ...props
}: ComboboxChipsInputProps) {
  return (
    <UIComboboxInput
      {...props}
      className={unstyled ? className : cn("ui-combobox__chips-input", className)}
    />
  );
}

/**
 * The selected value. Wraps the ui-sdk renderless value so a class can sit on
 * the span, or renders the labels when no children are given.
 */
export interface ComboboxValueProps extends Omit<
  ComponentProps<typeof UIComboboxValue>,
  "className"
> {
  unstyled?: boolean;
  className?: string;
}

export function ComboboxValue({ unstyled = false, className, ...props }: ComboboxValueProps) {
  return (
    <span className={unstyled ? className : cn("ui-combobox__value", className)}>
      <UIComboboxValue {...props} />
    </span>
  );
}
