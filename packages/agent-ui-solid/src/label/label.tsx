"use client";

import { omit } from "solid-js";
import type { JSX } from "@solidjs/web";
import { Label as UILabel } from "@ui-sdk/solid/label";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/label/label.css";

type UILabelProps = Parameters<typeof UILabel>[0];

export interface LabelProps extends Omit<UILabelProps, "class"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

/**
 * shadcn-shaped label on the ui-sdk label behavior, which names any control
 * by `for` or wrapping.
 */
export function Label(props: LabelProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return <UILabel {...rest} class={props.unstyled ? props.class : cn("ui-label", props.class)} />;
}
