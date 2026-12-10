"use client";

import type { ComponentProps, ReactNode } from "react";
import {
  OTPInput as UIOTPInput,
  OTPInputGroup as UIOTPInputGroup,
  OTPInputSeparator as UIOTPInputSeparator,
  OTPInputSlot as UIOTPInputSlot,
} from "@ui-sdk/react/otp-input";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/input-otp/input-otp.css";

type UIOTPInputProps = ComponentProps<typeof UIOTPInput>;
type UIOTPInputGroupProps = ComponentProps<typeof UIOTPInputGroup>;
type UIOTPInputSlotProps = ComponentProps<typeof UIOTPInputSlot>;
type UIOTPInputSeparatorProps = ComponentProps<typeof UIOTPInputSeparator>;

export interface InputOTPProps extends Omit<UIOTPInputProps, "className" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: ReactNode;
}

export interface InputOTPGroupProps extends Omit<UIOTPInputGroupProps, "className" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: ReactNode;
}

export interface InputOTPSlotProps extends Omit<UIOTPInputSlotProps, "className" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: ReactNode;
}

export interface InputOTPSeparatorProps extends Omit<
  UIOTPInputSeparatorProps,
  "className" | "children"
> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: ReactNode;
}

/**
 * shadcn-shaped one-time-code input. The ui-sdk input keeps the real textbox,
 * the active slot and the fake caret; each slot only carries styling.
 */
export function InputOTP({ unstyled = false, className, ...props }: InputOTPProps) {
  const styled = !unstyled;
  return <UIOTPInput {...props} className={styled ? cn("ui-input-otp", className) : className} />;
}

export function InputOTPGroup({
  unstyled = false,
  className,
  children,
  ...props
}: InputOTPGroupProps) {
  const styled = !unstyled;
  return (
    <UIOTPInputGroup
      {...props}
      className={styled ? cn("ui-input-otp__group", className) : className}
    >
      {children}
    </UIOTPInputGroup>
  );
}

export function InputOTPSlot({ unstyled = false, className, ...props }: InputOTPSlotProps) {
  const styled = !unstyled;
  return (
    <UIOTPInputSlot
      {...props}
      className={styled ? cn("ui-input-otp__slot", className) : className}
    />
  );
}

export function InputOTPSeparator({
  unstyled = false,
  className,
  children,
  ...props
}: InputOTPSeparatorProps) {
  const styled = !unstyled;
  return (
    <UIOTPInputSeparator
      {...props}
      role="separator"
      className={styled ? cn("ui-input-otp__separator", className) : className}
    >
      {children}
    </UIOTPInputSeparator>
  );
}
