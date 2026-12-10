"use client";

import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import {
  ScrollArea as UIScrollArea,
  ScrollAreaContent as UIScrollAreaContent,
  ScrollAreaScrollbar as UIScrollAreaScrollbar,
  ScrollAreaThumb as UIScrollAreaThumb,
  ScrollAreaViewport as UIScrollAreaViewport,
} from "@ui-sdk/solid/scroll-area";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/scroll-area/scroll-area.css";

export type ScrollBarOrientation = "vertical" | "horizontal";

export interface ScrollAreaProps extends Omit<Parameters<typeof UIScrollArea>[0], "class"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export interface ScrollBarProps extends Omit<
  Parameters<typeof UIScrollAreaScrollbar>[0],
  "class" | "orientation"
> {
  /** Axis the scrollbar scrolls; rendered as `data-orientation`. */
  orientation?: ScrollBarOrientation;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

/**
 * shadcn-shaped scroll area on the ui-sdk solid scroll behavior. Native wheel,
 * touch, keyboard and find-in-page scrolling stay in the browser.
 */
export function ScrollArea(props: ScrollAreaProps): JSX.Element {
  return (
    <UIScrollArea
      {...omit(props, "unstyled", "class")}
      class={props.unstyled ? props.class : cn("ui-scroll-area", props.class)}
    >
      <UIScrollAreaViewport class={props.unstyled ? undefined : "ui-scroll-area__viewport"}>
        <UIScrollAreaContent class={props.unstyled ? undefined : "ui-scroll-area__content"}>
          {props.children}
        </UIScrollAreaContent>
      </UIScrollAreaViewport>
      <ScrollBar unstyled={props.unstyled} />
    </UIScrollArea>
  );
}

export function ScrollBar(props: ScrollBarProps): JSX.Element {
  return (
    <UIScrollAreaScrollbar
      {...omit(props, "orientation", "unstyled", "class")}
      orientation={props.orientation ?? "vertical"}
      class={props.unstyled ? props.class : cn("ui-scroll-area__scrollbar", props.class)}
    >
      <UIScrollAreaThumb class={props.unstyled ? undefined : "ui-scroll-area__thumb"} />
    </UIScrollAreaScrollbar>
  );
}
