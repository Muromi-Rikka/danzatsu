"use client";

import { omit } from "solid-js";
import type { JSX } from "@solidjs/web";
import { Textarea as UITextarea } from "@ui-sdk/solid/textarea";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/textarea/textarea.css";

type UITextareaProps = Parameters<typeof UITextarea>[0];

export interface TextareaProps extends Omit<UITextareaProps, "class"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

/**
 * shadcn-shaped multi-line field on the ui-sdk textarea behavior: controlled
 * values, change reasons and Field wiring come from `@ui-sdk/solid`.
 */
export function Textarea(props: TextareaProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UITextarea {...rest} class={props.unstyled ? props.class : cn("ui-textarea", props.class)} />
  );
}
