"use client";

import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import {
  Toast as UIToast,
  ToastAction as UIToastAction,
  ToastClose as UIToastClose,
  ToastDescription as UIToastDescription,
  ToastRegion,
  ToastTitle as UIToastTitle,
  toast as sharedToast,
  type ToastType,
} from "@ui-sdk/solid/toast";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/toast/toast.css";

export interface ToasterProps extends Omit<
  Parameters<typeof ToastRegion>[0],
  "children" | "class" | "toaster"
> {
  /** Edge the region sits on. */
  side?: "top" | "bottom";
  /** Where along that edge the region sits. */
  align?: "start" | "center" | "end";
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export interface ToastProps extends Omit<Parameters<typeof UIToast>[0], "class" | "type"> {
  /** Notification type; rendered as `data-type`. */
  type?: ToastType;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export interface ToastTitleProps extends Omit<Parameters<typeof UIToastTitle>[0], "class"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export interface ToastDescriptionProps extends Omit<
  Parameters<typeof UIToastDescription>[0],
  "class"
> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export interface ToastActionProps extends Omit<Parameters<typeof UIToastAction>[0], "class"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export interface ToastCloseProps extends Omit<Parameters<typeof UIToastClose>[0], "class"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

export interface UseToastReturn {
  /** Shows a toast from anywhere: `toast("Saved")`, `toast.success(...)`. */
  toast: typeof sharedToast;
  /** Closes one toast by id, or every toast without one. */
  dismiss: (id?: string) => void;
}

function CloseIcon(): JSX.Element {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      aria-hidden="true"
    >
      <path d="M4 4l8 8M12 4L4 12" />
    </svg>
  );
}

/**
 * shadcn-shaped toast region on the ui-sdk solid toast behavior.
 */
export function Toaster(props: ToasterProps): JSX.Element {
  return (
    <ToastRegion
      {...omit(props, "side", "align", "unstyled", "class")}
      toaster={sharedToast}
      side={props.side}
      align={props.align}
      class={props.unstyled ? props.class : cn("ui-toast-region", props.class)}
    >
      {() => (
        <Toast unstyled={props.unstyled}>
          <div class="ui-toast__content">
            <ToastTitle unstyled={props.unstyled} />
            <ToastDescription unstyled={props.unstyled} />
          </div>
          <ToastAction unstyled={props.unstyled} />
          <ToastClose unstyled={props.unstyled} aria-label="Close">
            <CloseIcon />
          </ToastClose>
        </Toast>
      )}
    </ToastRegion>
  );
}

export function Toast(props: ToastProps): JSX.Element {
  return (
    <UIToast
      {...omit(props, "type", "unstyled", "class")}
      data-type={props.type}
      class={props.unstyled ? props.class : cn("ui-toast", props.class)}
    />
  );
}

export function ToastTitle(props: ToastTitleProps): JSX.Element {
  return (
    <UIToastTitle
      {...omit(props, "unstyled", "class")}
      class={props.unstyled ? props.class : cn("ui-toast__title", props.class)}
    />
  );
}

export function ToastDescription(props: ToastDescriptionProps): JSX.Element {
  return (
    <UIToastDescription
      {...omit(props, "unstyled", "class")}
      class={props.unstyled ? props.class : cn("ui-toast__description", props.class)}
    />
  );
}

export function ToastAction(props: ToastActionProps): JSX.Element {
  return (
    <UIToastAction
      {...omit(props, "unstyled", "class")}
      class={props.unstyled ? props.class : cn("ui-toast__action", props.class)}
    />
  );
}

export function ToastClose(props: ToastCloseProps): JSX.Element {
  return (
    <UIToastClose
      {...omit(props, "unstyled", "class")}
      class={props.unstyled ? props.class : cn("ui-toast__close", props.class)}
    >
      {props.children ?? <CloseIcon />}
    </UIToastClose>
  );
}

/** The shared toaster and a dismiss helper, in the shape shadcn's `useToast` returns. */
export function useToast(): UseToastReturn {
  return { toast: sharedToast, dismiss: (id) => sharedToast.dismiss(id) };
}
