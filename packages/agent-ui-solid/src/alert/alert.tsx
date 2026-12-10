"use client";

import { omit } from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/alert/alert.css";

export type AlertVariant = "default" | "destructive";

type AlertPartProps = Omit<JSX.HTMLAttributes<HTMLDivElement>, "class"> & {
  unstyled?: boolean;
  class?: string;
};

export interface AlertProps extends Omit<JSX.HTMLAttributes<HTMLDivElement>, "class"> {
  /** Visual treatment; rendered as `data-variant` for the stylesheet. */
  variant?: AlertVariant;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

/**
 * shadcn-shaped alert: a static callout that stays visible until dismissed
 * by the surrounding content.
 */
export function Alert(props: AlertProps): JSX.Element {
  const rest = omit(props, "variant", "unstyled", "class");
  return (
    <div
      role="alert"
      {...rest}
      data-variant={props.unstyled ? undefined : (props.variant ?? "default")}
      class={props.unstyled ? props.class : cn("ui-alert", props.class)}
    />
  );
}

export function AlertTitle(props: AlertPartProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <div {...rest} class={props.unstyled ? props.class : cn("ui-alert__title", props.class)} />
  );
}

export function AlertDescription(props: AlertPartProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <div
      {...rest}
      class={props.unstyled ? props.class : cn("ui-alert__description", props.class)}
    />
  );
}
