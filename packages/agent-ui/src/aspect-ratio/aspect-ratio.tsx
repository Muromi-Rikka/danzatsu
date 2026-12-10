"use client";

import type { ComponentProps } from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/aspect-ratio/aspect-ratio.css";

export interface AspectRatioProps extends Omit<ComponentProps<"div">, "className"> {
  /** Width-to-height ratio; defaults to `16 / 9` and is set inline. */
  ratio?: number;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

/**
 * shadcn-shaped aspect ratio box: keeps its content at a fixed proportion.
 */
export function AspectRatio({
  ratio = 16 / 9,
  unstyled = false,
  className,
  style,
  ...props
}: AspectRatioProps) {
  return (
    <div
      {...props}
      style={{ ...style, aspectRatio: ratio }}
      className={unstyled ? className : cn("ui-aspect-ratio", className)}
    />
  );
}
