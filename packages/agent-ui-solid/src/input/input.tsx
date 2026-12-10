"use client";

import { omit } from "solid-js";
import type { JSX } from "@solidjs/web";
import { Input as UIInput } from "@ui-sdk/solid/input";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/input/input.css";

type UIInputProps = Parameters<typeof UIInput>[0];

export interface InputProps extends Omit<UIInputProps, "class"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

/**
 * shadcn-shaped text input on the ui-sdk input behavior: controlled values,
 * change reasons, clear parts and Field wiring come from `@ui-sdk/solid`.
 */
export function Input(props: InputProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return <UIInput {...rest} class={props.unstyled ? props.class : cn("ui-input", props.class)} />;
}
