"use client";

import type { ComponentProps } from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/card/card.css";

export type CardSize = "default" | "sm";

type CardPartProps = Omit<ComponentProps<"div">, "className"> & {
  unstyled?: boolean;
  className?: string;
};

export interface CardProps extends Omit<ComponentProps<"div">, "className"> {
  /** Control spacing density; rendered as `data-size`. */
  size?: CardSize;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

/**
 * shadcn-shaped card: a bordered surface that groups related content.
 */
export function Card({ size = "default", unstyled = false, className, ...props }: CardProps) {
  return (
    <div
      {...props}
      data-size={unstyled ? undefined : size}
      className={unstyled ? className : cn("ui-card", className)}
    />
  );
}

export function CardHeader({ unstyled = false, className, ...props }: CardPartProps) {
  return <div {...props} className={unstyled ? className : cn("ui-card__header", className)} />;
}

export function CardTitle({ unstyled = false, className, ...props }: CardPartProps) {
  return <div {...props} className={unstyled ? className : cn("ui-card__title", className)} />;
}

export function CardDescription({ unstyled = false, className, ...props }: CardPartProps) {
  return (
    <div {...props} className={unstyled ? className : cn("ui-card__description", className)} />
  );
}

export function CardAction({ unstyled = false, className, ...props }: CardPartProps) {
  return <div {...props} className={unstyled ? className : cn("ui-card__action", className)} />;
}

export function CardContent({ unstyled = false, className, ...props }: CardPartProps) {
  return <div {...props} className={unstyled ? className : cn("ui-card__content", className)} />;
}

export function CardFooter({ unstyled = false, className, ...props }: CardPartProps) {
  return <div {...props} className={unstyled ? className : cn("ui-card__footer", className)} />;
}
