"use client";

import type { JSX } from "@solidjs/web";
import { createContext, omit, useContext } from "solid-js";
import {
  Dialog as UIDialog,
  DialogBackdrop as UIDialogBackdrop,
  DialogClose as UIDialogClose,
  DialogContent as UIDialogContent,
  DialogDescription as UIDialogDescription,
  DialogTitle as UIDialogTitle,
  DialogTrigger as UIDialogTrigger,
} from "@ui-sdk/solid/dialog";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/dialog/dialog.css";

type UIDialogProps = Parameters<typeof UIDialog>[0];
type UIDialogContentProps = Parameters<typeof UIDialogContent>[0];

export interface DialogProps extends Omit<UIDialogProps, "children"> {
  /** Content of the dialog: its trigger, its overlay and its content. */
  children?: JSX.Element;
}

type DialogPortalDefaults = {
  container?: UIDialogContentProps["container"];
  inline?: boolean;
};

const DialogPortalContext = createContext<DialogPortalDefaults>({});

export interface DialogPortalProps {
  /** Renders the popup into this element instead of in place. */
  container?: UIDialogContentProps["container"];
  /** Keeps the dialog and its overlay where they are in the page. */
  inline?: boolean;
  children?: JSX.Element;
}

/**
 * shadcn-shaped dialog on the ui-sdk dialog behavior. The portal supplies
 * defaults to `DialogContent` and renders no element.
 */
export function Dialog(props: DialogProps): JSX.Element {
  return <UIDialog {...props} />;
}

export function DialogPortal(props: DialogPortalProps): JSX.Element {
  return (
    <DialogPortalContext value={{ container: props.container, inline: props.inline }}>
      {props.children}
    </DialogPortalContext>
  );
}

export type DialogTriggerProps = Omit<
  Parameters<typeof UIDialogTrigger>[0],
  "class" | "children"
> & {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
  children?: JSX.Element;
};

export function DialogTrigger(props: DialogTriggerProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "children");
  return (
    <UIDialogTrigger
      {...rest}
      class={props.unstyled ? props.class : cn("ui-dialog__trigger", props.class)}
    >
      {props.children}
    </UIDialogTrigger>
  );
}

export type DialogOverlayProps = Omit<
  Parameters<typeof UIDialogBackdrop>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
};

export function DialogOverlay(props: DialogOverlayProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIDialogBackdrop
      {...rest}
      class={props.unstyled ? props.class : cn("ui-dialog__overlay", props.class)}
    />
  );
}

export type DialogContentProps = Omit<
  Parameters<typeof UIDialogContent>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function DialogContent(props: DialogContentProps): JSX.Element {
  const defaults = useContext(DialogPortalContext);
  const rest = omit(props, "class", "unstyled", "children");
  return (
    <>
      <DialogOverlay />
      <UIDialogContent
        {...rest}
        inline={props.inline ?? defaults.inline ?? false}
        container={props.container ?? defaults.container}
        class={props.unstyled ? props.class : cn("ui-dialog__content", props.class)}
      >
        {props.children}
      </UIDialogContent>
    </>
  );
}

export type DialogHeaderProps = JSX.IntrinsicElements["div"] & {
  unstyled?: boolean;
  class?: string;
};

export function DialogHeader(props: DialogHeaderProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <div {...rest} class={props.unstyled ? props.class : cn("ui-dialog__header", props.class)} />
  );
}

export type DialogFooterProps = JSX.IntrinsicElements["div"] & {
  unstyled?: boolean;
  class?: string;
};

export function DialogFooter(props: DialogFooterProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <div {...rest} class={props.unstyled ? props.class : cn("ui-dialog__footer", props.class)} />
  );
}

export type DialogTitleProps = Omit<Parameters<typeof UIDialogTitle>[0], "class" | "children"> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function DialogTitle(props: DialogTitleProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIDialogTitle
      {...rest}
      class={props.unstyled ? props.class : cn("ui-dialog__title", props.class)}
    />
  );
}

export type DialogDescriptionProps = Omit<
  Parameters<typeof UIDialogDescription>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function DialogDescription(props: DialogDescriptionProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIDialogDescription
      {...rest}
      class={props.unstyled ? props.class : cn("ui-dialog__description", props.class)}
    />
  );
}

export type DialogCloseProps = Omit<Parameters<typeof UIDialogClose>[0], "class" | "children"> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function DialogClose(props: DialogCloseProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "children");
  return (
    <UIDialogClose
      {...rest}
      class={props.unstyled ? props.class : cn("ui-dialog__close", props.class)}
    >
      {props.children}
    </UIDialogClose>
  );
}
