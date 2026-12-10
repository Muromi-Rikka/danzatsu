"use client";

import { createContext, useContext, useMemo, type ComponentProps, type ReactNode } from "react";
import {
  Dialog as UIDialog,
  DialogBackdrop as UIDialogBackdrop,
  DialogClose as UIDialogClose,
  DialogContent as UIDialogContent,
  DialogDescription as UIDialogDescription,
  DialogTitle as UIDialogTitle,
  DialogTrigger as UIDialogTrigger,
} from "@ui-sdk/react/dialog";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { asChildRender } from "../lib/slot";
import "@danzatsu/agent-ui-core/css/dialog/dialog.css";

export interface DialogProps extends Omit<ComponentProps<typeof UIDialog>, "children"> {
  /** Content of the dialog: its trigger, its overlay and its content. */
  children?: ReactNode;
}

type DialogPortalDefaults = {
  container?: ComponentProps<typeof UIDialogContent>["container"];
  inline?: boolean;
};

const DialogPortalContext = createContext<DialogPortalDefaults>({});

export interface DialogPortalProps {
  /** Renders the popup into this element instead of in place. */
  container?: ComponentProps<typeof UIDialogContent>["container"];
  /** Keeps the dialog and its overlay where they are in the page. */
  inline?: boolean;
  children?: ReactNode;
}

/**
 * shadcn-shaped dialog on the ui-sdk dialog behavior: focus trapping,
 * Escape, outside presses and focus return come from `@ui-sdk/react`.
 * The portal supplies defaults to `DialogContent` and renders no element.
 */
export function Dialog(props: DialogProps) {
  return <UIDialog {...props} />;
}

/**
 * Supplies `container` and `inline` defaults to the dialog parts below it.
 * It renders no element of its own, so it can wrap the trigger and content.
 */
export function DialogPortal({ container, inline, children }: DialogPortalProps) {
  const value = useMemo(() => ({ container, inline }), [container, inline]);
  return <DialogPortalContext.Provider value={value}>{children}</DialogPortalContext.Provider>;
}

export type DialogTriggerProps = Omit<
  ComponentProps<typeof UIDialogTrigger>,
  "className" | "children"
> & {
  /** Merges the trigger's props into the single child instead of a `<button>`. */
  asChild?: boolean;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function DialogTrigger({
  asChild = false,
  unstyled = false,
  className,
  children,
  render,
  ...props
}: DialogTriggerProps) {
  const content = asChild ? {} : { children };
  return (
    <UIDialogTrigger
      {...props}
      {...content}
      render={asChild ? asChildRender(children) : render}
      className={unstyled ? className : cn("ui-dialog__trigger", className)}
    />
  );
}

export type DialogOverlayProps = Omit<
  ComponentProps<typeof UIDialogBackdrop>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
};

export function DialogOverlay({ unstyled = false, className, ...props }: DialogOverlayProps) {
  return (
    <UIDialogBackdrop
      {...props}
      className={unstyled ? className : cn("ui-dialog__overlay", className)}
    />
  );
}

export type DialogContentProps = Omit<
  ComponentProps<typeof UIDialogContent>,
  "className" | "children"
> & {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function DialogContent({
  unstyled = false,
  className,
  children,
  inline,
  container,
  ...props
}: DialogContentProps) {
  const defaults = useContext(DialogPortalContext);
  return (
    <>
      <DialogOverlay />
      <UIDialogContent
        {...props}
        inline={inline ?? defaults.inline ?? false}
        container={container ?? defaults.container}
        className={unstyled ? className : cn("ui-dialog__content", className)}
      >
        {children}
      </UIDialogContent>
    </>
  );
}

export type DialogHeaderProps = ComponentProps<"div"> & {
  unstyled?: boolean;
  className?: string;
};

export function DialogHeader({ unstyled = false, className, ...props }: DialogHeaderProps) {
  return <div {...props} className={unstyled ? className : cn("ui-dialog__header", className)} />;
}

export type DialogFooterProps = ComponentProps<"div"> & {
  unstyled?: boolean;
  className?: string;
};

export function DialogFooter({ unstyled = false, className, ...props }: DialogFooterProps) {
  return <div {...props} className={unstyled ? className : cn("ui-dialog__footer", className)} />;
}

export type DialogTitleProps = Omit<
  ComponentProps<typeof UIDialogTitle>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function DialogTitle({ unstyled = false, className, ...props }: DialogTitleProps) {
  return (
    <UIDialogTitle
      {...props}
      className={unstyled ? className : cn("ui-dialog__title", className)}
    />
  );
}

export type DialogDescriptionProps = Omit<
  ComponentProps<typeof UIDialogDescription>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function DialogDescription({
  unstyled = false,
  className,
  ...props
}: DialogDescriptionProps) {
  return (
    <UIDialogDescription
      {...props}
      className={unstyled ? className : cn("ui-dialog__description", className)}
    />
  );
}

export type DialogCloseProps = Omit<
  ComponentProps<typeof UIDialogClose>,
  "className" | "children"
> & {
  /** Merges the close button's props into the single child instead of a `<button>`. */
  asChild?: boolean;
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function DialogClose({
  asChild = false,
  unstyled = false,
  className,
  children,
  render,
  ...props
}: DialogCloseProps) {
  const content = asChild ? {} : { children };
  return (
    <UIDialogClose
      {...props}
      {...content}
      render={asChild ? asChildRender(children) : render}
      className={unstyled ? className : cn("ui-dialog__close", className)}
    />
  );
}
