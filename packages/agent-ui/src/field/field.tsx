"use client";

import type { ComponentProps, ReactNode } from "react";
import {
  Field as UIField,
  FieldDescription as UIFieldDescription,
  FieldError as UIFieldError,
  FieldGroup as UIFieldGroup,
  FieldLabel as UIFieldLabel,
  FieldLegend as UIFieldLegend,
  FieldSet as UIFieldSet,
} from "@ui-sdk/react/field";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/field/field.css";

type UIFieldProps = ComponentProps<typeof UIField>;
type UIFieldLabelProps = ComponentProps<typeof UIFieldLabel>;
type UIFieldDescriptionProps = ComponentProps<typeof UIFieldDescription>;
type UIFieldErrorProps = ComponentProps<typeof UIFieldError>;
type UIFieldGroupProps = ComponentProps<typeof UIFieldGroup>;
type UIFieldLegendProps = ComponentProps<typeof UIFieldLegend>;
type UIFieldSetProps = ComponentProps<typeof UIFieldSet>;

export type FieldOrientation = "vertical" | "horizontal";
export type FieldLegendVariant = "legend" | "label";

export interface FieldProps extends Omit<UIFieldProps, "className" | "children"> {
  /** Stack the label and control, or place them side by side. */
  orientation?: FieldOrientation;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: ReactNode;
}

export interface FieldLabelProps extends Omit<UIFieldLabelProps, "className" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: ReactNode;
}

export interface FieldDescriptionProps extends Omit<
  UIFieldDescriptionProps,
  "className" | "children"
> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: ReactNode;
}

export interface FieldErrorProps extends Omit<UIFieldErrorProps, "className" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: ReactNode;
}

export interface FieldGroupProps extends Omit<UIFieldGroupProps, "className" | "children"> {
  /** Stack the fields, or place them side by side. */
  orientation?: FieldOrientation;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: ReactNode;
}

export interface FieldLegendProps extends Omit<UIFieldLegendProps, "className" | "children"> {
  /** Legend sized text, or label sized text. */
  variant?: FieldLegendVariant;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: ReactNode;
}

export interface FieldSetProps extends Omit<UIFieldSetProps, "className" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: ReactNode;
}

export interface FieldContentProps extends Omit<ComponentProps<"div">, "className" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: ReactNode;
}

export interface FieldTitleProps extends Omit<ComponentProps<"div">, "className" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: ReactNode;
}

export interface FieldSeparatorProps extends Omit<ComponentProps<"div">, "className" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: ReactNode;
}

/** A field: the ui-sdk primitive wires the label, description and errors to the control by id. */
export function Field({
  orientation = "vertical",
  unstyled = false,
  className,
  ...props
}: FieldProps) {
  const styled = !unstyled;
  return (
    <UIField
      {...props}
      data-orientation={styled ? orientation : undefined}
      className={styled ? cn("ui-field", className) : className}
    />
  );
}

export function FieldLabel({ unstyled = false, className, ...props }: FieldLabelProps) {
  const styled = !unstyled;
  return (
    <UIFieldLabel {...props} className={styled ? cn("ui-field__label", className) : className} />
  );
}

export function FieldDescription({ unstyled = false, className, ...props }: FieldDescriptionProps) {
  const styled = !unstyled;
  return (
    <UIFieldDescription
      {...props}
      className={styled ? cn("ui-field__description", className) : className}
    />
  );
}

export function FieldError({ unstyled = false, className, ...props }: FieldErrorProps) {
  const styled = !unstyled;
  return (
    <UIFieldError {...props} className={styled ? cn("ui-field__error", className) : className} />
  );
}

export function FieldGroup({
  orientation = "vertical",
  unstyled = false,
  className,
  ...props
}: FieldGroupProps) {
  const styled = !unstyled;
  return (
    <UIFieldGroup
      {...props}
      data-orientation={styled ? orientation : undefined}
      className={styled ? cn("ui-field__group", className) : className}
    />
  );
}

export function FieldLegend({
  variant = "legend",
  unstyled = false,
  className,
  ...props
}: FieldLegendProps) {
  const styled = !unstyled;
  return (
    <UIFieldLegend
      {...props}
      data-variant={styled ? variant : undefined}
      className={styled ? cn("ui-field__legend", className) : className}
    />
  );
}

export function FieldSet({ unstyled = false, className, ...props }: FieldSetProps) {
  const styled = !unstyled;
  return <UIFieldSet {...props} className={styled ? cn("ui-field__set", className) : className} />;
}

export function FieldContent({ unstyled = false, className, ...props }: FieldContentProps) {
  const styled = !unstyled;
  return <div {...props} className={styled ? cn("ui-field__content", className) : className} />;
}

export function FieldTitle({ unstyled = false, className, ...props }: FieldTitleProps) {
  const styled = !unstyled;
  return <div {...props} className={styled ? cn("ui-field__title", className) : className} />;
}

export function FieldSeparator({
  unstyled = false,
  className,
  children,
  ...props
}: FieldSeparatorProps) {
  const styled = !unstyled;
  return (
    <div
      {...props}
      data-content={children ? "true" : "false"}
      className={styled ? cn("ui-field__separator", className) : className}
    >
      {styled ? <div className="ui-field__separator-line" aria-hidden="true" /> : null}
      {children ? (
        <span className={styled ? cn("ui-field__separator-content") : undefined}>{children}</span>
      ) : null}
    </div>
  );
}
