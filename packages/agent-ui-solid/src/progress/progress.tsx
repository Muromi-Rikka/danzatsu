"use client";

import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import {
  Progress as UIProgress,
  ProgressIndicator as UIProgressIndicator,
  ProgressTrack as UIProgressTrack,
  ProgressValue as UIProgressValue,
} from "@ui-sdk/solid/progress";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/progress/progress.css";

type UIProgressProps = Parameters<typeof UIProgress>[0];
type UIProgressTrackProps = Parameters<typeof UIProgressTrack>[0];
type UIProgressIndicatorProps = Parameters<typeof UIProgressIndicator>[0];
type UIProgressValueProps = Parameters<typeof UIProgressValue>[0];

export interface ProgressProps extends Omit<UIProgressProps, "class" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
  children?: JSX.Element;
}

export interface ProgressTrackProps extends Omit<UIProgressTrackProps, "class" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
  children?: JSX.Element;
}

export interface ProgressIndicatorProps extends Omit<
  UIProgressIndicatorProps,
  "class" | "children"
> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
  children?: JSX.Element;
}

export interface ProgressValueProps extends Omit<UIProgressValueProps, "class" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
  children?: JSX.Element;
}

/**
 * shadcn-shaped progress on the ui-sdk progressbar. The indicator's width
 * comes from ui-sdk; the root keeps the accessible value up to date.
 */
export function Progress(props: ProgressProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  const styled = () => !props.unstyled;
  return <UIProgress {...rest} class={styled() ? cn("ui-progress", props.class) : props.class} />;
}

export function ProgressTrack(props: ProgressTrackProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  const styled = () => !props.unstyled;
  return (
    <UIProgressTrack
      {...rest}
      class={styled() ? cn("ui-progress__track", props.class) : props.class}
    />
  );
}

export function ProgressIndicator(props: ProgressIndicatorProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  const styled = () => !props.unstyled;
  return (
    <UIProgressIndicator
      {...rest}
      class={styled() ? cn("ui-progress__indicator", props.class) : props.class}
    />
  );
}

export function ProgressValue(props: ProgressValueProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  const styled = () => !props.unstyled;
  return (
    <UIProgressValue
      {...rest}
      class={styled() ? cn("ui-progress__value", props.class) : props.class}
    />
  );
}
