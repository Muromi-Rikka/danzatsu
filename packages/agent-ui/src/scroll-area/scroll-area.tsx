"use client";

import type { ReactNode } from "react";
import {
  ScrollArea as UIScrollArea,
  ScrollAreaContent as UIScrollAreaContent,
  ScrollAreaScrollbar as UIScrollAreaScrollbar,
  ScrollAreaThumb as UIScrollAreaThumb,
  ScrollAreaViewport as UIScrollAreaViewport,
} from "@ui-sdk/react/scroll-area";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/scroll-area/scroll-area.css";

export type ScrollBarOrientation = "vertical" | "horizontal";

export interface ScrollAreaProps extends Omit<
  Parameters<typeof UIScrollArea>[0],
  "className" | "children"
> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export interface ScrollBarProps extends Omit<
  Parameters<typeof UIScrollAreaScrollbar>[0],
  "className" | "children" | "orientation"
> {
  /** Axis the scrollbar scrolls; rendered as `data-orientation`. */
  orientation?: ScrollBarOrientation;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

/**
 * shadcn-shaped scroll area: the root, viewport and content come from
 * `@ui-sdk/react`, which keeps native wheel, touch, keyboard and find-in-page
 * scrolling and adds the overflow state attributes the stylesheet reads.
 */
export function ScrollArea({ unstyled = false, className, children, ...props }: ScrollAreaProps) {
  return (
    <UIScrollArea {...props} className={unstyled ? className : cn("ui-scroll-area", className)}>
      <UIScrollAreaViewport className={unstyled ? undefined : "ui-scroll-area__viewport"}>
        <UIScrollAreaContent className={unstyled ? undefined : "ui-scroll-area__content"}>
          {children}
        </UIScrollAreaContent>
      </UIScrollAreaViewport>
      <ScrollBar unstyled={unstyled} />
    </UIScrollArea>
  );
}

export function ScrollBar({
  orientation = "vertical",
  unstyled = false,
  className,
  ...props
}: ScrollBarProps) {
  return (
    <UIScrollAreaScrollbar
      {...props}
      orientation={orientation}
      className={unstyled ? className : cn("ui-scroll-area__scrollbar", className)}
    >
      <UIScrollAreaThumb className={unstyled ? undefined : "ui-scroll-area__thumb"} />
    </UIScrollAreaScrollbar>
  );
}
