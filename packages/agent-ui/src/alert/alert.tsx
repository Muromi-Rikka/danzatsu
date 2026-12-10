"use client";

import type { ComponentProps } from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/alert/alert.css";

export type AlertVariant = "default" | "destructive";

type AlertPartProps = Omit<ComponentProps<"div">, "className"> & {
  unstyled?: boolean;
  className?: string;
};

export interface AlertProps extends Omit<ComponentProps<"div">, "className"> {
  /** Visual treatment; rendered as `data-variant` for the stylesheet. */
  variant?: AlertVariant;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

/**
 * shadcn-shaped alert: a static callout that stays visible until dismissed
 * by the surrounding content.
 */
export function Alert({ variant = "default", unstyled = false, className, ...props }: AlertProps) {
  return (
    <div
      role="alert"
      {...props}
      data-variant={unstyled ? undefined : variant}
      className={unstyled ? className : cn("ui-alert", className)}
    />
  );
}

export function AlertTitle({ unstyled = false, className, ...props }: AlertPartProps) {
  return <div {...props} className={unstyled ? className : cn("ui-alert__title", className)} />;
}

export function AlertDescription({ unstyled = false, className, ...props }: AlertPartProps) {
  return (
    <div {...props} className={unstyled ? className : cn("ui-alert__description", className)} />
  );
}
