"use client";

import { createContext, useContext, useMemo, type ComponentProps, type ReactNode } from "react";
import {
  Drawer as UIDrawer,
  DrawerBackdrop as UIDrawerBackdrop,
  DrawerClose as UIDrawerClose,
  DrawerContent as UIDrawerContent,
  DrawerDescription as UIDrawerDescription,
  DrawerHandle as UIDrawerHandle,
  DrawerTitle as UIDrawerTitle,
  DrawerTrigger as UIDrawerTrigger,
} from "@ui-sdk/react/drawer";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { asChildRender } from "../lib/slot";
import "@danzatsu/agent-ui-core/css/drawer/drawer.css";

export type DrawerSide = "top" | "right" | "bottom" | "left";

export interface DrawerProps extends Omit<ComponentProps<typeof UIDrawer>, "children"> {
  /** The edge the drawer slides from; the drawer's side is a root option. */
  side?: DrawerSide;
  children?: ReactNode;
}

type DrawerPortalDefaults = {
  container?: ComponentProps<typeof UIDrawerContent>["container"];
};

const DrawerPortalContext = createContext<DrawerPortalDefaults>({});

export interface DrawerPortalProps {
  /** Renders the popup into this element instead of in place. */
  container?: ComponentProps<typeof UIDrawerContent>["container"];
  children?: ReactNode;
}

/**
 * shadcn-shaped drawer on the ui-sdk drawer: a sheet that follows the pointer
 * and snaps. Drag, Escape, outside presses and focus return come from `@ui-sdk/react`.
 */
export function Drawer({ side = "bottom", ...props }: DrawerProps) {
  return <UIDrawer {...props} side={side} />;
}

export function DrawerPortal({ container, children }: DrawerPortalProps) {
  const value = useMemo(() => ({ container }), [container]);
  return <DrawerPortalContext.Provider value={value}>{children}</DrawerPortalContext.Provider>;
}

export type DrawerTriggerProps = Omit<
  ComponentProps<typeof UIDrawerTrigger>,
  "className" | "children"
> & {
  asChild?: boolean;
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function DrawerTrigger({
  asChild = false,
  unstyled = false,
  className,
  children,
  render,
  ...props
}: DrawerTriggerProps) {
  const content = asChild ? {} : { children };
  return (
    <UIDrawerTrigger
      {...props}
      {...content}
      render={asChild ? asChildRender(children) : render}
      className={unstyled ? className : cn("ui-drawer__trigger", className)}
    />
  );
}

export type DrawerCloseProps = Omit<
  ComponentProps<typeof UIDrawerClose>,
  "className" | "children"
> & {
  asChild?: boolean;
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function DrawerClose({
  asChild = false,
  unstyled = false,
  className,
  children,
  render,
  ...props
}: DrawerCloseProps) {
  const content = asChild ? {} : { children };
  return (
    <UIDrawerClose
      {...props}
      {...content}
      render={asChild ? asChildRender(children) : render}
      className={unstyled ? className : cn("ui-drawer__close", className)}
    />
  );
}

export type DrawerOverlayProps = Omit<
  ComponentProps<typeof UIDrawerBackdrop>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
};

export function DrawerOverlay({ unstyled = false, className, ...props }: DrawerOverlayProps) {
  return (
    <UIDrawerBackdrop
      {...props}
      className={unstyled ? className : cn("ui-drawer__overlay", className)}
    />
  );
}

export type DrawerContentProps = Omit<
  ComponentProps<typeof UIDrawerContent>,
  "className" | "children"
> & {
  /** The edge the drawer slides from; rendered as `data-side`. Set it on `Drawer` too. */
  side?: DrawerSide;
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function DrawerContent({
  side = "bottom",
  unstyled = false,
  className,
  children,
  container,
  ...props
}: DrawerContentProps) {
  const defaults = useContext(DrawerPortalContext);
  return (
    <>
      <DrawerOverlay />
      <UIDrawerContent
        {...props}
        container={container ?? defaults.container}
        data-side={unstyled ? undefined : side}
        className={unstyled ? className : cn("ui-drawer__content", className)}
      >
        {children}
      </UIDrawerContent>
    </>
  );
}

export type DrawerHandleProps = Omit<
  ComponentProps<typeof UIDrawerHandle>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

/**
 * The grabber. Pressing it moves to the next snap point; arrow keys, Home and
 * End step. Give it an accessible name, like `aria-label="Resize"`.
 */
export function DrawerHandle({ unstyled = false, className, ...props }: DrawerHandleProps) {
  return (
    <UIDrawerHandle
      {...props}
      className={unstyled ? className : cn("ui-drawer__handle", className)}
    />
  );
}

export type DrawerHeaderProps = ComponentProps<"div"> & {
  unstyled?: boolean;
  className?: string;
};

export function DrawerHeader({ unstyled = false, className, ...props }: DrawerHeaderProps) {
  return <div {...props} className={unstyled ? className : cn("ui-drawer__header", className)} />;
}

export type DrawerFooterProps = ComponentProps<"div"> & {
  unstyled?: boolean;
  className?: string;
};

export function DrawerFooter({ unstyled = false, className, ...props }: DrawerFooterProps) {
  return <div {...props} className={unstyled ? className : cn("ui-drawer__footer", className)} />;
}

export type DrawerTitleProps = Omit<
  ComponentProps<typeof UIDrawerTitle>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function DrawerTitle({ unstyled = false, className, ...props }: DrawerTitleProps) {
  return (
    <UIDrawerTitle
      {...props}
      className={unstyled ? className : cn("ui-drawer__title", className)}
    />
  );
}

export type DrawerDescriptionProps = Omit<
  ComponentProps<typeof UIDrawerDescription>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function DrawerDescription({
  unstyled = false,
  className,
  ...props
}: DrawerDescriptionProps) {
  return (
    <UIDrawerDescription
      {...props}
      className={unstyled ? className : cn("ui-drawer__description", className)}
    />
  );
}
