"use client";

import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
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
} from "@ui-sdk/solid/combobox";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/combobox/combobox.css";

const ComboboxRoot = UICombobox<string, boolean>;
type UIComboboxProps = Parameters<typeof ComboboxRoot>[0];

export interface ComboboxProps extends Omit<UIComboboxProps, "query" | "onQueryChange"> {
  /** Controlled text in the search field. */
  inputValue?: string;
  /** Runs when the search field's text changes. */
  onInputValueChange?: (value: string) => void;
}

/** shadcn-shaped combobox on the ui-sdk solid combobox behavior. */
export function Combobox(props: ComboboxProps): JSX.Element {
  return (
    <ComboboxRoot
      {...omit(props, "inputValue", "onInputValueChange")}
      query={props.inputValue}
      onQueryChange={
        props.onInputValueChange ? (value: string) => props.onInputValueChange?.(value) : undefined
      }
    />
  );
}

type UIInputProps = Parameters<typeof UIComboboxInput>[0];

export interface ComboboxInputProps extends Omit<UIInputProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function ComboboxInput(props: ComboboxInputProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UIComboboxInput
      {...rest}
      class={props.unstyled ? props.class : cn("ui-combobox__input", props.class)}
    />
  );
}

type UITriggerProps = Parameters<typeof UIComboboxTrigger>[0];

export interface ComboboxTriggerProps extends Omit<UITriggerProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function ComboboxTrigger(props: ComboboxTriggerProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UIComboboxTrigger
      {...rest}
      class={props.unstyled ? props.class : cn("ui-combobox__trigger", props.class)}
    />
  );
}

type UIContentProps = Parameters<typeof UIComboboxContent>[0];

export interface ComboboxContentProps extends Omit<UIContentProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function ComboboxContent(props: ComboboxContentProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UIComboboxContent
      {...rest}
      class={props.unstyled ? props.class : cn("ui-combobox__content", props.class)}
    />
  );
}

type UIListProps = Parameters<typeof UIComboboxList>[0];

export interface ComboboxListProps extends Omit<UIListProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function ComboboxList(props: ComboboxListProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UIComboboxList
      {...rest}
      class={props.unstyled ? props.class : cn("ui-combobox__list", props.class)}
    />
  );
}

type UIItemProps = Parameters<typeof UIComboboxItem>[0];

export interface ComboboxItemProps extends Omit<UIItemProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function ComboboxItem(props: ComboboxItemProps): JSX.Element {
  const rest = omit(props, "unstyled", "class", "children");
  return (
    <UIComboboxItem
      {...rest}
      class={props.unstyled ? props.class : cn("ui-combobox__item", props.class)}
    >
      {props.children}
      <UIComboboxItemIndicator
        class={props.unstyled ? undefined : "ui-combobox__indicator"}
        aria-hidden="true"
      >
        <svg class="ui-combobox__check" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M5 13l4 4L19 7"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </UIComboboxItemIndicator>
    </UIComboboxItem>
  );
}

type UIGroupProps = Parameters<typeof UIComboboxGroup>[0];

export interface ComboboxGroupProps extends Omit<UIGroupProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function ComboboxGroup(props: ComboboxGroupProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UIComboboxGroup
      {...rest}
      class={props.unstyled ? props.class : cn("ui-combobox__group", props.class)}
    />
  );
}

type UIGroupLabelProps = Parameters<typeof UIComboboxGroupLabel>[0];

/** The heading of a group inside the list. */
export interface ComboboxLabelProps extends Omit<UIGroupLabelProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function ComboboxLabel(props: ComboboxLabelProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UIComboboxGroupLabel
      {...rest}
      class={props.unstyled ? props.class : cn("ui-combobox__label", props.class)}
    />
  );
}

type UIEmptyProps = Parameters<typeof UIComboboxEmpty>[0];

export interface ComboboxEmptyProps extends Omit<UIEmptyProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function ComboboxEmpty(props: ComboboxEmptyProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UIComboboxEmpty
      {...rest}
      class={props.unstyled ? props.class : cn("ui-combobox__empty", props.class)}
    />
  );
}

type UISeparatorProps = Parameters<typeof UIComboboxSeparator>[0];

export interface ComboboxSeparatorProps extends Omit<UISeparatorProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function ComboboxSeparator(props: ComboboxSeparatorProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UIComboboxSeparator
      {...rest}
      class={props.unstyled ? props.class : cn("ui-combobox__separator", props.class)}
    />
  );
}

type UIChipsProps = Parameters<typeof UIComboboxChips>[0];

export interface ComboboxChipsProps extends Omit<UIChipsProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function ComboboxChips(props: ComboboxChipsProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UIComboboxChips
      {...rest}
      class={props.unstyled ? props.class : cn("ui-combobox__chips", props.class)}
    />
  );
}

type UIChipProps = Parameters<typeof UIComboboxChip>[0];

export interface ComboboxChipProps extends Omit<UIChipProps, "class"> {
  unstyled?: boolean;
  class?: string;
  /** Shows a button that removes this value. */
  showRemove?: boolean;
}

export function ComboboxChip(props: ComboboxChipProps): JSX.Element {
  const rest = omit(props, "unstyled", "class", "showRemove", "children");
  return (
    <UIComboboxChip
      {...rest}
      class={props.unstyled ? props.class : cn("ui-combobox__chip", props.class)}
    >
      {props.children}
      {(props.showRemove ?? true) ? (
        <UIComboboxChipRemove
          class={props.unstyled ? undefined : "ui-combobox__chip-remove"}
          aria-label="Remove"
        >
          <span aria-hidden="true">×</span>
        </UIComboboxChipRemove>
      ) : null}
    </UIComboboxChip>
  );
}

/** The search field inside `ComboboxChips`, for multiple values. */
export interface ComboboxChipsInputProps extends Omit<UIInputProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function ComboboxChipsInput(props: ComboboxChipsInputProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UIComboboxInput
      {...rest}
      class={props.unstyled ? props.class : cn("ui-combobox__chips-input", props.class)}
    />
  );
}

type UIValueProps = Parameters<typeof UIComboboxValue>[0];

export interface ComboboxValueProps extends UIValueProps {
  unstyled?: boolean;
  class?: string;
}

export function ComboboxValue(props: ComboboxValueProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <span class={props.unstyled ? props.class : cn("ui-combobox__value", props.class)}>
      <UIComboboxValue {...rest} />
    </span>
  );
}
