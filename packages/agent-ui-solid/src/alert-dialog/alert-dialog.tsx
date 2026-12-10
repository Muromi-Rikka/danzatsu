"use client";

import type { JSX } from "@solidjs/web";
import { createContext, omit, useContext } from "solid-js";
import {
  AlertDialog as UIAlertDialog,
  AlertDialogBackdrop as UIAlertDialogBackdrop,
  AlertDialogClose as UIAlertDialogClose,
  AlertDialogContent as UIAlertDialogContent,
  AlertDialogDescription as UIAlertDialogDescription,
  AlertDialogTitle as UIAlertDialogTitle,
  AlertDialogTrigger as UIAlertDialogTrigger,
} from "@ui-sdk/solid/alert-dialog";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/alert-dialog/alert-dialog.css";

type UIAlertDialogProps = Parameters<typeof UIAlertDialog>[0];
type UIAlertDialogContentProps = Parameters<typeof UIAlertDialogContent>[0];

export type AlertDialogSize = "default" | "sm";
export type AlertDialogActionVariant = "default" | "destructive" | "outline";

export interface AlertDialogProps extends Omit<UIAlertDialogProps, "children"> {
  /** Content of the alert dialog: its trigger, overlay and content. */
  children?: JSX.Element;
}

type AlertDialogPortalDefaults = {
  container?: UIAlertDialogContentProps["container"];
  inline?: boolean;
};

const AlertDialogPortalContext = createContext<AlertDialogPortalDefaults>({});

export interface AlertDialogPortalProps {
  /** Renders the popup into this element instead of in place. */
  container?: UIAlertDialogContentProps["container"];
  /** Keeps the dialog and its overlay where they are in the page. */
  inline?: boolean;
  children?: JSX.Element;
}

/**
 * shadcn-shaped alert dialog on the ui-sdk dialog behavior: it waits for an
 * explicit answer, and Escape or an outside press does not dismiss it unless
 * the caller passes `dismissible`.
 */
export function AlertDialog(props: AlertDialogProps): JSX.Element {
  return <UIAlertDialog {...props} />;
}

export function AlertDialogPortal(props: AlertDialogPortalProps): JSX.Element {
  return (
    <AlertDialogPortalContext value={{ container: props.container, inline: props.inline }}>
      {props.children}
    </AlertDialogPortalContext>
  );
}

export type AlertDialogTriggerProps = Omit<
  Parameters<typeof UIAlertDialogTrigger>[0],
  "class" | "children"
> & {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
  children?: JSX.Element;
};

export function AlertDialogTrigger(props: AlertDialogTriggerProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "children");
  return (
    <UIAlertDialogTrigger
      {...rest}
      class={props.unstyled ? props.class : cn("ui-alert-dialog__trigger", props.class)}
    >
      {props.children}
    </UIAlertDialogTrigger>
  );
}

export type AlertDialogOverlayProps = Omit<
  Parameters<typeof UIAlertDialogBackdrop>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
};

export function AlertDialogOverlay(props: AlertDialogOverlayProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIAlertDialogBackdrop
      {...rest}
      class={props.unstyled ? props.class : cn("ui-alert-dialog__overlay", props.class)}
    />
  );
}

export type AlertDialogContentProps = Omit<
  Parameters<typeof UIAlertDialogContent>[0],
  "class" | "children"
> & {
  /** Panel width; rendered as `data-size` for the stylesheet. */
  size?: AlertDialogSize;
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function AlertDialogContent(props: AlertDialogContentProps): JSX.Element {
  const defaults = useContext(AlertDialogPortalContext);
  const rest = omit(props, "class", "unstyled", "children", "size", "inline", "container");
  return (
    <>
      <AlertDialogOverlay />
      <UIAlertDialogContent
        {...rest}
        inline={props.inline ?? defaults.inline ?? false}
        container={props.container ?? defaults.container}
        data-size={props.unstyled ? undefined : (props.size ?? "default")}
        class={props.unstyled ? props.class : cn("ui-alert-dialog__content", props.class)}
      >
        {props.children}
      </UIAlertDialogContent>
    </>
  );
}

export type AlertDialogHeaderProps = JSX.IntrinsicElements["div"] & {
  unstyled?: boolean;
  class?: string;
};

export function AlertDialogHeader(props: AlertDialogHeaderProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <div
      {...rest}
      class={props.unstyled ? props.class : cn("ui-alert-dialog__header", props.class)}
    />
  );
}

export type AlertDialogFooterProps = JSX.IntrinsicElements["div"] & {
  unstyled?: boolean;
  class?: string;
};

export function AlertDialogFooter(props: AlertDialogFooterProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <div
      {...rest}
      class={props.unstyled ? props.class : cn("ui-alert-dialog__footer", props.class)}
    />
  );
}

export type AlertDialogTitleProps = Omit<
  Parameters<typeof UIAlertDialogTitle>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function AlertDialogTitle(props: AlertDialogTitleProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIAlertDialogTitle
      {...rest}
      class={props.unstyled ? props.class : cn("ui-alert-dialog__title", props.class)}
    />
  );
}

export type AlertDialogDescriptionProps = Omit<
  Parameters<typeof UIAlertDialogDescription>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function AlertDialogDescription(props: AlertDialogDescriptionProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIAlertDialogDescription
      {...rest}
      class={props.unstyled ? props.class : cn("ui-alert-dialog__description", props.class)}
    />
  );
}

export type AlertDialogActionProps = Omit<
  Parameters<typeof UIAlertDialogClose>[0],
  "class" | "children"
> & {
  /** Visual treatment; rendered as `data-variant` for the stylesheet. */
  variant?: AlertDialogActionVariant;
  /** Control height and padding; rendered as `data-size`. */
  size?: "default" | "sm";
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function AlertDialogAction(props: AlertDialogActionProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "variant", "size");
  return (
    <UIAlertDialogClose
      {...rest}
      data-variant={props.unstyled ? undefined : (props.variant ?? "default")}
      data-size={props.unstyled ? undefined : (props.size ?? "default")}
      class={props.unstyled ? props.class : cn("ui-alert-dialog__action", props.class)}
    />
  );
}

export type AlertDialogCancelProps = Omit<
  Parameters<typeof UIAlertDialogClose>[0],
  "class" | "children"
> & {
  variant?: AlertDialogActionVariant;
  size?: "default" | "sm";
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function AlertDialogCancel(props: AlertDialogCancelProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "variant", "size");
  return (
    <UIAlertDialogClose
      {...rest}
      data-variant={props.unstyled ? undefined : (props.variant ?? "outline")}
      data-size={props.unstyled ? undefined : (props.size ?? "default")}
      class={props.unstyled ? props.class : cn("ui-alert-dialog__action", props.class)}
    />
  );
}
