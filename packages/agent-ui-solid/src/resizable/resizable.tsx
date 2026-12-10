"use client";

import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import {
  Resizable as UIResizable,
  ResizableHandle as UIResizableHandle,
  ResizablePanel as UIResizablePanel,
} from "@ui-sdk/solid/resizable";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/resizable/resizable.css";

export type ResizableDirection = "horizontal" | "vertical";

export interface ResizablePanelGroupProps extends Omit<
  Parameters<typeof UIResizable>[0],
  "class" | "orientation"
> {
  /** Direction the panels are laid out in; rendered as `data-orientation`. */
  direction?: ResizableDirection;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export interface ResizablePanelProps extends Omit<Parameters<typeof UIResizablePanel>[0], "class"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export interface ResizableHandleProps extends Omit<
  Parameters<typeof UIResizableHandle>[0],
  "class"
> {
  /** Shows the centered grip that shadcn draws on the handle. */
  withHandle?: boolean;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

/**
 * shadcn-shaped resizable panel group on the ui-sdk solid resizable behavior.
 * Compose custom tags through `render`; Solid has no `asChild`.
 */
export function ResizablePanelGroup(props: ResizablePanelGroupProps): JSX.Element {
  return (
    <UIResizable
      {...omit(props, "direction", "unstyled", "class")}
      orientation={props.direction ?? "horizontal"}
      class={props.unstyled ? props.class : cn("ui-resizable", props.class)}
    />
  );
}

export function ResizablePanel(props: ResizablePanelProps): JSX.Element {
  return (
    <UIResizablePanel
      {...omit(props, "unstyled", "class")}
      class={props.unstyled ? props.class : cn("ui-resizable__panel", props.class)}
    />
  );
}

export function ResizableHandle(props: ResizableHandleProps): JSX.Element {
  return (
    <UIResizableHandle
      {...omit(props, "withHandle", "unstyled", "class")}
      class={props.unstyled ? props.class : cn("ui-resizable__handle", props.class)}
    >
      {props.withHandle ? (
        <div class="ui-resizable__grip" aria-hidden="true">
          <svg viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M3 2v6M7 2v6" />
          </svg>
        </div>
      ) : null}
      {props.children}
    </UIResizableHandle>
  );
}
