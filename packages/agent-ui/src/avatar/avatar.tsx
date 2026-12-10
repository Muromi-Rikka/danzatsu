"use client";

import type { ComponentProps } from "react";
import {
  Avatar as UIAvatar,
  AvatarFallback as UIAvatarFallback,
  AvatarImage as UIAvatarImage,
} from "@ui-sdk/react/avatar";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/avatar/avatar.css";

export type AvatarSize = "default" | "sm" | "lg";

type AvatarImageProps = Omit<ComponentProps<typeof UIAvatarImage>, "className"> & {
  unstyled?: boolean;
  className?: string;
};
type AvatarFallbackProps = Omit<ComponentProps<typeof UIAvatarFallback>, "className"> & {
  unstyled?: boolean;
  className?: string;
};
type AvatarSpanProps = Omit<ComponentProps<"span">, "className"> & {
  unstyled?: boolean;
  className?: string;
};
type AvatarDivProps = Omit<ComponentProps<"div">, "className"> & {
  unstyled?: boolean;
  className?: string;
};

export interface AvatarProps extends Omit<ComponentProps<typeof UIAvatar>, "className"> {
  /** Control diameter; rendered as `data-size`. */
  size?: AvatarSize;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

/**
 * shadcn-shaped avatar on the ui-sdk avatar behavior, which swaps the image
 * for its fallback while loading or after a failure.
 */
export function Avatar({ size = "default", unstyled = false, className, ...props }: AvatarProps) {
  return (
    <UIAvatar
      {...props}
      data-size={unstyled ? undefined : size}
      className={unstyled ? className : cn("ui-avatar", className)}
    />
  );
}

export function AvatarImage({ unstyled = false, className, ...props }: AvatarImageProps) {
  return (
    <UIAvatarImage
      {...props}
      className={unstyled ? className : cn("ui-avatar__image", className)}
    />
  );
}

export function AvatarFallback({ unstyled = false, className, ...props }: AvatarFallbackProps) {
  return (
    <UIAvatarFallback
      {...props}
      className={unstyled ? className : cn("ui-avatar__fallback", className)}
    />
  );
}

export function AvatarBadge({ unstyled = false, className, ...props }: AvatarSpanProps) {
  return <span {...props} className={unstyled ? className : cn("ui-avatar__badge", className)} />;
}

export function AvatarGroup({ unstyled = false, className, ...props }: AvatarDivProps) {
  return <div {...props} className={unstyled ? className : cn("ui-avatar__group", className)} />;
}
