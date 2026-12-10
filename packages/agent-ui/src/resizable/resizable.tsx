"use client";

import type { ReactNode } from "react";
import {
  Resizable as UIResizable,
  ResizableHandle as UIResizableHandle,
  ResizablePanel as UIResizablePanel,
} from "@ui-sdk/react/resizable";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/resizable/resizable.css";

export type ResizableDirection = "horizontal" | "vertical";

export interface ResizablePanelGroupProps extends Omit<
  Parameters<typeof UIResizable>[0],
  "className" | "children" | "orientation"
> {
  /** Direction the panels are laid out in; rendered as `data-orientation`. */
  direction?: ResizableDirection;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export interface ResizablePanelProps extends Omit<
  Parameters<typeof UIResizablePanel>[0],
  "className" | "children"
> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export interface ResizableHandleProps extends Omit<
  Parameters<typeof UIResizableHandle>[0],
  "className" | "children"
> {
  /** Shows the centered grip that shadcn draws on the handle. */
  withHandle?: boolean;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

/**
 * shadcn-shaped resizable panel group on the ui-sdk resizable behavior:
 * pointer drags, arrow-key resizing, collapse and layout callbacks all come
 * from `@ui-sdk/react`.
 */
export function ResizablePanelGroup({
  direction = "horizontal",
  unstyled = false,
  className,
  children,
  ...props
}: ResizablePanelGroupProps) {
  return (
    <UIResizable
      {...props}
      orientation={direction}
      className={unstyled ? className : cn("ui-resizable", className)}
    >
      {children}
    </UIResizable>
  );
}

export function ResizablePanel({
  unstyled = false,
  className,
  children,
  ...props
}: ResizablePanelProps) {
  return (
    <UIResizablePanel
      {...props}
      className={unstyled ? className : cn("ui-resizable__panel", className)}
    >
      {children}
    </UIResizablePanel>
  );
}

export function ResizableHandle({
  withHandle = false,
  unstyled = false,
  className,
  children,
  ...props
}: ResizableHandleProps) {
  return (
    <UIResizableHandle
      {...props}
      className={unstyled ? className : cn("ui-resizable__handle", className)}
    >
      {withHandle ? (
        <div className="ui-resizable__grip" aria-hidden="true">
          <svg viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M3 2v6M7 2v6" />
          </svg>
        </div>
      ) : null}
      {children}
    </UIResizableHandle>
  );
}
