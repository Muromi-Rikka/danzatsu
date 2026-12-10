"use client";

import { omit } from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/skeleton/skeleton.css";

export interface SkeletonProps extends Omit<
  JSX.HTMLAttributes<HTMLDivElement>,
  "class" | "aria-hidden"
> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
  /** Hides the placeholder from assistive technology. */
  "aria-hidden"?: "true" | "false";
}

/**
 * shadcn-shaped loading placeholder: a pulsing block, hidden from assistive
 * technology while it has no content of its own.
 */
export function Skeleton(props: SkeletonProps): JSX.Element {
  const rest = omit(props, "unstyled", "class", "children");
  return (
    <div
      {...rest}
      aria-hidden={props["aria-hidden"] ?? (props.children ? undefined : "true")}
      class={props.unstyled ? props.class : cn("ui-skeleton", props.class)}
    >
      {props.children}
    </div>
  );
}
