"use client";

import {
  Toast as UIToast,
  ToastAction as UIToastAction,
  ToastClose as UIToastClose,
  ToastDescription as UIToastDescription,
  ToastRegion,
  ToastTitle as UIToastTitle,
  toast as sharedToast,
  type ToastType,
} from "@ui-sdk/react/toast";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/toast/toast.css";

export interface ToasterProps extends Omit<
  Parameters<typeof ToastRegion>[0],
  "children" | "className" | "toaster"
> {
  /** Edge the region sits on. */
  side?: "top" | "bottom";
  /** Where along that edge the region sits. */
  align?: "start" | "center" | "end";
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export interface ToastProps extends Omit<Parameters<typeof UIToast>[0], "className"> {
  /** Notification type; rendered as `data-type`. */
  type?: ToastType;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export interface ToastTitleProps extends Omit<Parameters<typeof UIToastTitle>[0], "className"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export interface ToastDescriptionProps extends Omit<
  Parameters<typeof UIToastDescription>[0],
  "className"
> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export interface ToastActionProps extends Omit<Parameters<typeof UIToastAction>[0], "className"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export interface ToastCloseProps extends Omit<Parameters<typeof UIToastClose>[0], "className"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export interface UseToastReturn {
  /** Shows a toast from anywhere: `toast("Saved")`, `toast.success(...)`. */
  toast: typeof sharedToast;
  /** Closes one toast by id, or every toast without one. */
  dismiss: (id?: string) => void;
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d="M4 4l8 8M12 4L4 12" />
    </svg>
  );
}

/**
 * shadcn-shaped toast region on the ui-sdk toast behavior: stacking, timers,
 * swipe dismissal, Escape and screen-reader announcements come from
 * `@ui-sdk/react`.
 */
export function Toaster({ side, align, unstyled = false, className, ...props }: ToasterProps) {
  return (
    <ToastRegion
      {...props}
      toaster={sharedToast}
      side={side}
      align={align}
      className={unstyled ? className : cn("ui-toast-region", className)}
    >
      {() => (
        <Toast unstyled={unstyled}>
          <div className="ui-toast__content">
            <ToastTitle unstyled={unstyled} />
            <ToastDescription unstyled={unstyled} />
          </div>
          <ToastAction unstyled={unstyled} />
          <ToastClose unstyled={unstyled} aria-label="Close">
            <CloseIcon />
          </ToastClose>
        </Toast>
      )}
    </ToastRegion>
  );
}

export function Toast({ type, unstyled = false, className, children, ...props }: ToastProps) {
  return (
    <UIToast
      {...props}
      data-type={type}
      className={unstyled ? className : cn("ui-toast", className)}
    >
      {children}
    </UIToast>
  );
}

export function ToastTitle({ unstyled = false, className, ...props }: ToastTitleProps) {
  return (
    <UIToastTitle {...props} className={unstyled ? className : cn("ui-toast__title", className)} />
  );
}

export function ToastDescription({ unstyled = false, className, ...props }: ToastDescriptionProps) {
  return (
    <UIToastDescription
      {...props}
      className={unstyled ? className : cn("ui-toast__description", className)}
    />
  );
}

export function ToastAction({ unstyled = false, className, ...props }: ToastActionProps) {
  return (
    <UIToastAction
      {...props}
      className={unstyled ? className : cn("ui-toast__action", className)}
    />
  );
}

export function ToastClose({ unstyled = false, className, children, ...props }: ToastCloseProps) {
  return (
    <UIToastClose {...props} className={unstyled ? className : cn("ui-toast__close", className)}>
      {children ?? <CloseIcon />}
    </UIToastClose>
  );
}

/** The shared toaster and a dismiss helper, in the shape shadcn's `useToast` returns. */
export function useToast(): UseToastReturn {
  return { toast: sharedToast, dismiss: (id) => sharedToast.dismiss(id) };
}
