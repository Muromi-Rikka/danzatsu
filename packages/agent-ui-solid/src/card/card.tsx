"use client";

import { omit } from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/card/card.css";

export type CardSize = "default" | "sm";

type CardPartProps = Omit<JSX.HTMLAttributes<HTMLDivElement>, "class"> & {
  unstyled?: boolean;
  class?: string;
};

export interface CardProps extends Omit<JSX.HTMLAttributes<HTMLDivElement>, "class"> {
  /** Control spacing density; rendered as `data-size`. */
  size?: CardSize;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

/**
 * shadcn-shaped card: a bordered surface that groups related content.
 */
export function Card(props: CardProps): JSX.Element {
  const rest = omit(props, "size", "unstyled", "class");
  return (
    <div
      {...rest}
      data-size={props.unstyled ? undefined : (props.size ?? "default")}
      class={props.unstyled ? props.class : cn("ui-card", props.class)}
    />
  );
}

export function CardHeader(props: CardPartProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <div {...rest} class={props.unstyled ? props.class : cn("ui-card__header", props.class)} />
  );
}

export function CardTitle(props: CardPartProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return <div {...rest} class={props.unstyled ? props.class : cn("ui-card__title", props.class)} />;
}

export function CardDescription(props: CardPartProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <div {...rest} class={props.unstyled ? props.class : cn("ui-card__description", props.class)} />
  );
}

export function CardAction(props: CardPartProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <div {...rest} class={props.unstyled ? props.class : cn("ui-card__action", props.class)} />
  );
}

export function CardContent(props: CardPartProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <div {...rest} class={props.unstyled ? props.class : cn("ui-card__content", props.class)} />
  );
}

export function CardFooter(props: CardPartProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <div {...rest} class={props.unstyled ? props.class : cn("ui-card__footer", props.class)} />
  );
}
