"use client";

import type { ComponentProps, ReactNode } from "react";
import {
  Progress as UIProgress,
  ProgressIndicator as UIProgressIndicator,
  ProgressTrack as UIProgressTrack,
  ProgressValue as UIProgressValue,
} from "@ui-sdk/react/progress";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/progress/progress.css";

type UIProgressProps = ComponentProps<typeof UIProgress>;
type UIProgressTrackProps = ComponentProps<typeof UIProgressTrack>;
type UIProgressIndicatorProps = ComponentProps<typeof UIProgressIndicator>;
type UIProgressValueProps = ComponentProps<typeof UIProgressValue>;

export interface ProgressProps extends Omit<UIProgressProps, "className" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: ReactNode;
}

export interface ProgressTrackProps extends Omit<UIProgressTrackProps, "className" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: ReactNode;
}

export interface ProgressIndicatorProps extends Omit<
  UIProgressIndicatorProps,
  "className" | "children"
> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: ReactNode;
}

export interface ProgressValueProps extends Omit<UIProgressValueProps, "className" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: ReactNode;
}

/**
 * shadcn-shaped progress on the ui-sdk progressbar. The indicator's width
 * comes from ui-sdk; the root keeps the accessible value up to date.
 */
export function Progress({ unstyled = false, className, ...props }: ProgressProps) {
  const styled = !unstyled;
  return <UIProgress {...props} className={styled ? cn("ui-progress", className) : className} />;
}

export function ProgressTrack({ unstyled = false, className, ...props }: ProgressTrackProps) {
  const styled = !unstyled;
  return (
    <UIProgressTrack
      {...props}
      className={styled ? cn("ui-progress__track", className) : className}
    />
  );
}

export function ProgressIndicator({
  unstyled = false,
  className,
  ...props
}: ProgressIndicatorProps) {
  const styled = !unstyled;
  return (
    <UIProgressIndicator
      {...props}
      className={styled ? cn("ui-progress__indicator", className) : className}
    />
  );
}

export function ProgressValue({ unstyled = false, className, ...props }: ProgressValueProps) {
  const styled = !unstyled;
  return (
    <UIProgressValue
      {...props}
      className={styled ? cn("ui-progress__value", className) : className}
    />
  );
}
