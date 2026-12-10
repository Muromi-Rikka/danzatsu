"use client";

import { omit } from "solid-js";
import type { JSX } from "@solidjs/web";
import { Separator as UISeparator } from "@ui-sdk/solid/separator";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/separator/separator.css";

type UISeparatorProps = Parameters<typeof UISeparator>[0];

export interface SeparatorProps extends Omit<UISeparatorProps, "class"> {
  /** Which way the line runs; passed to the ui-sdk separator. */
  orientation?: "horizontal" | "vertical";
  /** Hides the separator from assistive technology when it is only visual. */
  decorative?: boolean;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

/**
 * shadcn-shaped separator on the ui-sdk separator behavior, which announces
 * the orientation and leaves the line out of the tab order.
 */
export function Separator(props: SeparatorProps): JSX.Element {
  const rest = omit(props, "decorative", "unstyled", "class");
  return (
    <UISeparator
      {...rest}
      decorative={props.decorative ?? true}
      class={props.unstyled ? props.class : cn("ui-separator", props.class)}
    />
  );
}
