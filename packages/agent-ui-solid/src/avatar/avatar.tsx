"use client";

import { omit } from "solid-js";
import type { JSX } from "@solidjs/web";
import {
  Avatar as UIAvatar,
  AvatarFallback as UIAvatarFallback,
  AvatarImage as UIAvatarImage,
} from "@ui-sdk/solid/avatar";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/avatar/avatar.css";

export type AvatarSize = "default" | "sm" | "lg";

type AvatarImageProps = Omit<Parameters<typeof UIAvatarImage>[0], "class"> & {
  unstyled?: boolean;
  class?: string;
};
type AvatarFallbackProps = Omit<Parameters<typeof UIAvatarFallback>[0], "class"> & {
  unstyled?: boolean;
  class?: string;
};
type AvatarSpanProps = Omit<JSX.HTMLAttributes<HTMLSpanElement>, "class"> & {
  unstyled?: boolean;
  class?: string;
};
type AvatarDivProps = Omit<JSX.HTMLAttributes<HTMLDivElement>, "class"> & {
  unstyled?: boolean;
  class?: string;
};

type UIAvatarProps = Parameters<typeof UIAvatar>[0];

export interface AvatarProps extends Omit<UIAvatarProps, "class"> {
  /** Control diameter; rendered as `data-size`. */
  size?: AvatarSize;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

/**
 * shadcn-shaped avatar on the ui-sdk avatar behavior, which swaps the image
 * for its fallback while loading or after a failure.
 */
export function Avatar(props: AvatarProps): JSX.Element {
  const rest = omit(props, "size", "unstyled", "class", "children");
  return (
    <UIAvatar
      {...rest}
      data-size={props.unstyled ? undefined : (props.size ?? "default")}
      class={props.unstyled ? props.class : cn("ui-avatar", props.class)}
    >
      {(state) => (typeof props.children === "function" ? props.children(state) : props.children)}
    </UIAvatar>
  );
}

export function AvatarImage(props: AvatarImageProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UIAvatarImage
      {...rest}
      class={props.unstyled ? props.class : cn("ui-avatar__image", props.class)}
    />
  );
}

export function AvatarFallback(props: AvatarFallbackProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UIAvatarFallback
      {...rest}
      class={props.unstyled ? props.class : cn("ui-avatar__fallback", props.class)}
    />
  );
}

export function AvatarBadge(props: AvatarSpanProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <span {...rest} class={props.unstyled ? props.class : cn("ui-avatar__badge", props.class)} />
  );
}

export function AvatarGroup(props: AvatarDivProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <div {...rest} class={props.unstyled ? props.class : cn("ui-avatar__group", props.class)} />
  );
}
