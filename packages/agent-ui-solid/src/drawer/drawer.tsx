"use client";

import type { JSX } from "@solidjs/web";
import { createContext, omit, useContext } from "solid-js";
import {
  Drawer as UIDrawer,
  DrawerBackdrop as UIDrawerBackdrop,
  DrawerClose as UIDrawerClose,
  DrawerContent as UIDrawerContent,
  DrawerDescription as UIDrawerDescription,
  DrawerHandle as UIDrawerHandle,
  DrawerTitle as UIDrawerTitle,
  DrawerTrigger as UIDrawerTrigger,
} from "@ui-sdk/solid/drawer";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/drawer/drawer.css";

export type DrawerSide = "top" | "right" | "bottom" | "left";

type UIDrawerContentProps = Parameters<typeof UIDrawerContent>[0];

export interface DrawerProps extends Omit<Parameters<typeof UIDrawer>[0], "children"> {
  /** The edge the drawer slides from; the drawer's side is a root option. */
  side?: DrawerSide;
  children?: JSX.Element;
}

type DrawerPortalDefaults = {
  container?: UIDrawerContentProps["container"];
};

const DrawerPortalContext = createContext<DrawerPortalDefaults>({});

export interface DrawerPortalProps {
  /** Renders the popup into this element instead of in place. */
  container?: UIDrawerContentProps["container"];
  children?: JSX.Element;
}

/**
 * shadcn-shaped drawer on the ui-sdk drawer: a sheet that follows the pointer
 * and snaps. Drag, Escape, outside presses and focus return come from `@ui-sdk/solid`.
 */
export function Drawer(props: DrawerProps): JSX.Element {
  return <UIDrawer {...props} side={props.side ?? "bottom"} />;
}

export function DrawerPortal(props: DrawerPortalProps): JSX.Element {
  return (
    <DrawerPortalContext value={{ container: props.container }}>
      {props.children}
    </DrawerPortalContext>
  );
}

export type DrawerTriggerProps = Omit<
  Parameters<typeof UIDrawerTrigger>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function DrawerTrigger(props: DrawerTriggerProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "children");
  return (
    <UIDrawerTrigger
      {...rest}
      class={props.unstyled ? props.class : cn("ui-drawer__trigger", props.class)}
    >
      {props.children}
    </UIDrawerTrigger>
  );
}

export type DrawerCloseProps = Omit<Parameters<typeof UIDrawerClose>[0], "class" | "children"> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function DrawerClose(props: DrawerCloseProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "children");
  return (
    <UIDrawerClose
      {...rest}
      class={props.unstyled ? props.class : cn("ui-drawer__close", props.class)}
    >
      {props.children}
    </UIDrawerClose>
  );
}

export type DrawerOverlayProps = Omit<
  Parameters<typeof UIDrawerBackdrop>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
};

export function DrawerOverlay(props: DrawerOverlayProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIDrawerBackdrop
      {...rest}
      class={props.unstyled ? props.class : cn("ui-drawer__overlay", props.class)}
    />
  );
}

export type DrawerContentProps = Omit<
  Parameters<typeof UIDrawerContent>[0],
  "class" | "children"
> & {
  /** The edge the drawer slides from; rendered as `data-side`. Set it on `Drawer` too. */
  side?: DrawerSide;
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function DrawerContent(props: DrawerContentProps): JSX.Element {
  const defaults = useContext(DrawerPortalContext);
  const rest = omit(props, "class", "unstyled", "children", "side", "container");
  return (
    <>
      <DrawerOverlay />
      <UIDrawerContent
        {...rest}
        container={props.container ?? defaults.container}
        data-side={props.unstyled ? undefined : (props.side ?? "bottom")}
        class={props.unstyled ? props.class : cn("ui-drawer__content", props.class)}
      >
        {props.children}
      </UIDrawerContent>
    </>
  );
}

export type DrawerHandleProps = Omit<Parameters<typeof UIDrawerHandle>[0], "class" | "children"> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

/**
 * The grabber. Pressing it moves to the next snap point; arrow keys, Home and
 * End step. Give it an accessible name, like `aria-label="Resize"`.
 */
export function DrawerHandle(props: DrawerHandleProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIDrawerHandle
      {...rest}
      class={props.unstyled ? props.class : cn("ui-drawer__handle", props.class)}
    />
  );
}

export type DrawerHeaderProps = JSX.IntrinsicElements["div"] & {
  unstyled?: boolean;
  class?: string;
};

export function DrawerHeader(props: DrawerHeaderProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <div {...rest} class={props.unstyled ? props.class : cn("ui-drawer__header", props.class)} />
  );
}

export type DrawerFooterProps = JSX.IntrinsicElements["div"] & {
  unstyled?: boolean;
  class?: string;
};

export function DrawerFooter(props: DrawerFooterProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <div {...rest} class={props.unstyled ? props.class : cn("ui-drawer__footer", props.class)} />
  );
}

export type DrawerTitleProps = Omit<Parameters<typeof UIDrawerTitle>[0], "class" | "children"> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function DrawerTitle(props: DrawerTitleProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIDrawerTitle
      {...rest}
      class={props.unstyled ? props.class : cn("ui-drawer__title", props.class)}
    />
  );
}

export type DrawerDescriptionProps = Omit<
  Parameters<typeof UIDrawerDescription>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function DrawerDescription(props: DrawerDescriptionProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIDrawerDescription
      {...rest}
      class={props.unstyled ? props.class : cn("ui-drawer__description", props.class)}
    />
  );
}
