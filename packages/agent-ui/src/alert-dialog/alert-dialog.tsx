"use client";

import { createContext, useContext, useMemo, type ComponentProps, type ReactNode } from "react";
import {
  AlertDialog as UIAlertDialog,
  AlertDialogBackdrop as UIAlertDialogBackdrop,
  AlertDialogClose as UIAlertDialogClose,
  AlertDialogContent as UIAlertDialogContent,
  AlertDialogDescription as UIAlertDialogDescription,
  AlertDialogTitle as UIAlertDialogTitle,
  AlertDialogTrigger as UIAlertDialogTrigger,
} from "@ui-sdk/react/alert-dialog";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { asChildRender } from "../lib/slot";
import "@danzatsu/agent-ui-core/css/alert-dialog/alert-dialog.css";

export type AlertDialogSize = "default" | "sm";
export type AlertDialogActionVariant = "default" | "destructive" | "outline";

export interface AlertDialogProps extends Omit<ComponentProps<typeof UIAlertDialog>, "children"> {
  /** Content of the alert dialog: its trigger, overlay and content. */
  children?: ReactNode;
}

type AlertDialogPortalDefaults = {
  container?: ComponentProps<typeof UIAlertDialogContent>["container"];
  inline?: boolean;
};

const AlertDialogPortalContext = createContext<AlertDialogPortalDefaults>({});

export interface AlertDialogPortalProps {
  /** Renders the popup into this element instead of in place. */
  container?: ComponentProps<typeof UIAlertDialogContent>["container"];
  /** Keeps the dialog and its overlay where they are in the page. */
  inline?: boolean;
  children?: ReactNode;
}

/**
 * shadcn-shaped alert dialog on the ui-sdk dialog behavior: it waits for an
 * explicit answer, and Escape or an outside press does not dismiss it.
 */
export function AlertDialog(props: AlertDialogProps) {
  return <UIAlertDialog {...props} />;
}

export function AlertDialogPortal({ container, inline, children }: AlertDialogPortalProps) {
  const value = useMemo(() => ({ container, inline }), [container, inline]);
  return (
    <AlertDialogPortalContext.Provider value={value}>{children}</AlertDialogPortalContext.Provider>
  );
}

export type AlertDialogTriggerProps = Omit<
  ComponentProps<typeof UIAlertDialogTrigger>,
  "className" | "children"
> & {
  asChild?: boolean;
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function AlertDialogTrigger({
  asChild = false,
  unstyled = false,
  className,
  children,
  render,
  ...props
}: AlertDialogTriggerProps) {
  const content = asChild ? {} : { children };
  return (
    <UIAlertDialogTrigger
      {...props}
      {...content}
      render={asChild ? asChildRender(children) : render}
      className={unstyled ? className : cn("ui-alert-dialog__trigger", className)}
    />
  );
}

export type AlertDialogOverlayProps = Omit<
  ComponentProps<typeof UIAlertDialogBackdrop>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
};

export function AlertDialogOverlay({
  unstyled = false,
  className,
  ...props
}: AlertDialogOverlayProps) {
  return (
    <UIAlertDialogBackdrop
      {...props}
      className={unstyled ? className : cn("ui-alert-dialog__overlay", className)}
    />
  );
}

export type AlertDialogContentProps = Omit<
  ComponentProps<typeof UIAlertDialogContent>,
  "className" | "children"
> & {
  /** Panel width; rendered as `data-size` for the stylesheet. */
  size?: AlertDialogSize;
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function AlertDialogContent({
  size = "default",
  unstyled = false,
  className,
  children,
  inline,
  container,
  ...props
}: AlertDialogContentProps) {
  const defaults = useContext(AlertDialogPortalContext);
  return (
    <>
      <AlertDialogOverlay />
      <UIAlertDialogContent
        {...props}
        inline={inline ?? defaults.inline ?? false}
        container={container ?? defaults.container}
        data-size={unstyled ? undefined : size}
        className={unstyled ? className : cn("ui-alert-dialog__content", className)}
      >
        {children}
      </UIAlertDialogContent>
    </>
  );
}

export type AlertDialogHeaderProps = ComponentProps<"div"> & {
  unstyled?: boolean;
  className?: string;
};

export function AlertDialogHeader({
  unstyled = false,
  className,
  ...props
}: AlertDialogHeaderProps) {
  return (
    <div {...props} className={unstyled ? className : cn("ui-alert-dialog__header", className)} />
  );
}

export type AlertDialogFooterProps = ComponentProps<"div"> & {
  unstyled?: boolean;
  className?: string;
};

export function AlertDialogFooter({
  unstyled = false,
  className,
  ...props
}: AlertDialogFooterProps) {
  return (
    <div {...props} className={unstyled ? className : cn("ui-alert-dialog__footer", className)} />
  );
}

export type AlertDialogTitleProps = Omit<
  ComponentProps<typeof UIAlertDialogTitle>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function AlertDialogTitle({ unstyled = false, className, ...props }: AlertDialogTitleProps) {
  return (
    <UIAlertDialogTitle
      {...props}
      className={unstyled ? className : cn("ui-alert-dialog__title", className)}
    />
  );
}

export type AlertDialogDescriptionProps = Omit<
  ComponentProps<typeof UIAlertDialogDescription>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function AlertDialogDescription({
  unstyled = false,
  className,
  ...props
}: AlertDialogDescriptionProps) {
  return (
    <UIAlertDialogDescription
      {...props}
      className={unstyled ? className : cn("ui-alert-dialog__description", className)}
    />
  );
}

export type AlertDialogActionProps = Omit<
  ComponentProps<typeof UIAlertDialogClose>,
  "className" | "children"
> & {
  /** Visual treatment; rendered as `data-variant` for the stylesheet. */
  variant?: AlertDialogActionVariant;
  /** Control height and padding; rendered as `data-size`. */
  size?: "default" | "sm";
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function AlertDialogAction({
  variant = "default",
  size = "default",
  unstyled = false,
  className,
  ...props
}: AlertDialogActionProps) {
  return (
    <UIAlertDialogClose
      {...props}
      data-variant={unstyled ? undefined : variant}
      data-size={unstyled ? undefined : size}
      className={unstyled ? className : cn("ui-alert-dialog__action", className)}
    />
  );
}

export type AlertDialogCancelProps = Omit<
  ComponentProps<typeof UIAlertDialogClose>,
  "className" | "children"
> & {
  variant?: AlertDialogActionVariant;
  size?: "default" | "sm";
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function AlertDialogCancel({
  variant = "outline",
  size = "default",
  unstyled = false,
  className,
  ...props
}: AlertDialogCancelProps) {
  return (
    <UIAlertDialogClose
      {...props}
      data-variant={unstyled ? undefined : variant}
      data-size={unstyled ? undefined : size}
      className={unstyled ? className : cn("ui-alert-dialog__action", className)}
    />
  );
}
