"use client";

import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import {
  Field as UIField,
  FieldDescription as UIFieldDescription,
  FieldError as UIFieldError,
  FieldGroup as UIFieldGroup,
  FieldLabel as UIFieldLabel,
  FieldLegend as UIFieldLegend,
  FieldSet as UIFieldSet,
} from "@ui-sdk/solid/field";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/field/field.css";

type UIFieldProps = Parameters<typeof UIField>[0];
type UIFieldLabelProps = Parameters<typeof UIFieldLabel>[0];
type UIFieldDescriptionProps = Parameters<typeof UIFieldDescription>[0];
type UIFieldErrorProps = Parameters<typeof UIFieldError>[0];
type UIFieldGroupProps = Parameters<typeof UIFieldGroup>[0];
type UIFieldLegendProps = Parameters<typeof UIFieldLegend>[0];
type UIFieldSetProps = Parameters<typeof UIFieldSet>[0];

export type FieldOrientation = "vertical" | "horizontal";
export type FieldLegendVariant = "legend" | "label";

export interface FieldProps extends Omit<UIFieldProps, "class" | "children"> {
  /** Stack the label and control, or place them side by side. */
  orientation?: FieldOrientation;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
  children?: JSX.Element;
}

export interface FieldLabelProps extends Omit<UIFieldLabelProps, "class" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
  children?: JSX.Element;
}

export interface FieldDescriptionProps extends Omit<UIFieldDescriptionProps, "class" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
  children?: JSX.Element;
}

export interface FieldErrorProps extends Omit<UIFieldErrorProps, "class" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
  children?: JSX.Element;
}

export interface FieldGroupProps extends Omit<UIFieldGroupProps, "class" | "children"> {
  /** Stack the fields, or place them side by side. */
  orientation?: FieldOrientation;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
  children?: JSX.Element;
}

export interface FieldLegendProps extends Omit<UIFieldLegendProps, "class" | "children"> {
  /** Legend sized text, or label sized text. */
  variant?: FieldLegendVariant;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
  children?: JSX.Element;
}

export interface FieldSetProps extends Omit<UIFieldSetProps, "class" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
  children?: JSX.Element;
}

export interface FieldContentProps extends Omit<
  JSX.HTMLAttributes<HTMLDivElement>,
  "class" | "children"
> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
  children?: JSX.Element;
}

export interface FieldTitleProps extends Omit<
  JSX.HTMLAttributes<HTMLDivElement>,
  "class" | "children"
> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
  children?: JSX.Element;
}

export interface FieldSeparatorProps extends Omit<
  JSX.HTMLAttributes<HTMLDivElement>,
  "class" | "children"
> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
  children?: JSX.Element;
}

/** A field: the ui-sdk primitive wires the label, description and errors to the control by id. */
export function Field(props: FieldProps): JSX.Element {
  const rest = omit(props, "orientation", "unstyled", "class");
  const styled = () => !props.unstyled;
  return (
    <UIField
      {...rest}
      data-orientation={styled() ? (props.orientation ?? "vertical") : undefined}
      class={styled() ? cn("ui-field", props.class) : props.class}
    />
  );
}

export function FieldLabel(props: FieldLabelProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  const styled = () => !props.unstyled;
  return (
    <UIFieldLabel {...rest} class={styled() ? cn("ui-field__label", props.class) : props.class} />
  );
}

export function FieldDescription(props: FieldDescriptionProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  const styled = () => !props.unstyled;
  return (
    <UIFieldDescription
      {...rest}
      class={styled() ? cn("ui-field__description", props.class) : props.class}
    />
  );
}

export function FieldError(props: FieldErrorProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  const styled = () => !props.unstyled;
  return (
    <UIFieldError {...rest} class={styled() ? cn("ui-field__error", props.class) : props.class} />
  );
}

export function FieldGroup(props: FieldGroupProps): JSX.Element {
  const rest = omit(props, "orientation", "unstyled", "class");
  const styled = () => !props.unstyled;
  return (
    <UIFieldGroup
      {...rest}
      data-orientation={styled() ? (props.orientation ?? "vertical") : undefined}
      class={styled() ? cn("ui-field__group", props.class) : props.class}
    />
  );
}

export function FieldLegend(props: FieldLegendProps): JSX.Element {
  const rest = omit(props, "variant", "unstyled", "class");
  const styled = () => !props.unstyled;
  return (
    <UIFieldLegend
      {...rest}
      data-variant={styled() ? (props.variant ?? "legend") : undefined}
      class={styled() ? cn("ui-field__legend", props.class) : props.class}
    />
  );
}

export function FieldSet(props: FieldSetProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  const styled = () => !props.unstyled;
  return <UIFieldSet {...rest} class={styled() ? cn("ui-field__set", props.class) : props.class} />;
}

export function FieldContent(props: FieldContentProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  const styled = () => !props.unstyled;
  return <div {...rest} class={styled() ? cn("ui-field__content", props.class) : props.class} />;
}

export function FieldTitle(props: FieldTitleProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  const styled = () => !props.unstyled;
  return <div {...rest} class={styled() ? cn("ui-field__title", props.class) : props.class} />;
}

export function FieldSeparator(props: FieldSeparatorProps): JSX.Element {
  const rest = omit(props, "unstyled", "class", "children");
  const styled = () => !props.unstyled;
  const hasContent = () => props.children !== undefined && props.children !== null;
  return (
    <div
      {...rest}
      data-content={hasContent() ? "true" : "false"}
      class={styled() ? cn("ui-field__separator", props.class) : props.class}
    >
      {styled() ? <div class="ui-field__separator-line" aria-hidden="true" /> : null}
      {hasContent() ? (
        <span class={styled() ? cn("ui-field__separator-content") : undefined}>
          {props.children}
        </span>
      ) : null}
    </div>
  );
}
