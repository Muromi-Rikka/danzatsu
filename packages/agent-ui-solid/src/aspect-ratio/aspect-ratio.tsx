"use client";

import { omit } from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/aspect-ratio/aspect-ratio.css";

export interface AspectRatioProps extends Omit<JSX.HTMLAttributes<HTMLDivElement>, "class"> {
  /** Width-to-height ratio; defaults to `16 / 9` and is set inline. */
  ratio?: number;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

/**
 * shadcn-shaped aspect ratio box: keeps its content at a fixed proportion.
 */
export function AspectRatio(props: AspectRatioProps): JSX.Element {
  const rest = omit(props, "ratio", "unstyled", "class", "style");
  const mergedStyle = () => {
    const ratio = props.ratio ?? 16 / 9;
    return typeof props.style === "string"
      ? `${props.style};aspect-ratio: ${ratio}`
      : { ...props.style, "aspect-ratio": String(ratio) };
  };
  return (
    <div
      {...rest}
      style={mergedStyle()}
      class={props.unstyled ? props.class : cn("ui-aspect-ratio", props.class)}
    />
  );
}
