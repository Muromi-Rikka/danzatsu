"use client";

import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import {
  OTPInput as UIOTPInput,
  OTPInputGroup as UIOTPInputGroup,
  OTPInputSeparator as UIOTPInputSeparator,
  OTPInputSlot as UIOTPInputSlot,
} from "@ui-sdk/solid/otp-input";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/input-otp/input-otp.css";

type UIOTPInputProps = Parameters<typeof UIOTPInput>[0];
type UIOTPInputGroupProps = Parameters<typeof UIOTPInputGroup>[0];
type UIOTPInputSlotProps = Parameters<typeof UIOTPInputSlot>[0];
type UIOTPInputSeparatorProps = Parameters<typeof UIOTPInputSeparator>[0];

export interface InputOTPProps extends Omit<UIOTPInputProps, "class" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
  children?: JSX.Element;
}

export interface InputOTPGroupProps extends Omit<UIOTPInputGroupProps, "class" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
  children?: JSX.Element;
}

export interface InputOTPSlotProps extends Omit<UIOTPInputSlotProps, "class" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
  children?: JSX.Element;
}

export interface InputOTPSeparatorProps extends Omit<
  UIOTPInputSeparatorProps,
  "class" | "children"
> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
  children?: JSX.Element;
}

/**
 * shadcn-shaped one-time-code input. The ui-sdk input keeps the real textbox,
 * the active slot and the fake caret; each slot only carries styling.
 */
export function InputOTP(props: InputOTPProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  const styled = () => !props.unstyled;
  return <UIOTPInput {...rest} class={styled() ? cn("ui-input-otp", props.class) : props.class} />;
}

export function InputOTPGroup(props: InputOTPGroupProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  const styled = () => !props.unstyled;
  return (
    <UIOTPInputGroup
      {...rest}
      class={styled() ? cn("ui-input-otp__group", props.class) : props.class}
    />
  );
}

export function InputOTPSlot(props: InputOTPSlotProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  const styled = () => !props.unstyled;
  return (
    <UIOTPInputSlot
      {...rest}
      class={styled() ? cn("ui-input-otp__slot", props.class) : props.class}
    />
  );
}

export function InputOTPSeparator(props: InputOTPSeparatorProps): JSX.Element {
  const rest = omit(props, "unstyled", "class", "children");
  const styled = () => !props.unstyled;
  return (
    <UIOTPInputSeparator
      {...rest}
      role="separator"
      class={styled() ? cn("ui-input-otp__separator", props.class) : props.class}
    >
      {() => props.children}
    </UIOTPInputSeparator>
  );
}
