"use client";

import type { ComponentProps, ReactNode } from "react";
import {
  Drawer as UIDrawer,
  DrawerBackdrop as UIDrawerBackdrop,
  DrawerClose as UIDrawerClose,
  DrawerContent as UIDrawerContent,
  DrawerDescription as UIDrawerDescription,
  DrawerTitle as UIDrawerTitle,
  DrawerTrigger as UIDrawerTrigger,
} from "@ui-sdk/react/drawer";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { asChildRender } from "../lib/slot";
import "@danzatsu/agent-ui-core/css/sheet/sheet.css";

export type SheetSide = "top" | "right" | "bottom" | "left";

export interface SheetProps extends Omit<ComponentProps<typeof UIDrawer>, "children"> {
  /** The edge the sheet slides from; the drawer's side is a root option. */
  side?: SheetSide;
  children?: ReactNode;
}

/**
 * shadcn-shaped sheet on the ui-sdk drawer: a dialog that slides in from an edge.
 * Focus trapping, Escape, outside presses and dragging come from `@ui-sdk/react`.
 */
export function Sheet({ side = "right", ...props }: SheetProps) {
  return <UIDrawer {...props} side={side} />;
}

export type SheetTriggerProps = Omit<
  ComponentProps<typeof UIDrawerTrigger>,
  "className" | "children"
> & {
  asChild?: boolean;
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function SheetTrigger({
  asChild = false,
  unstyled = false,
  className,
  children,
  render,
  ...props
}: SheetTriggerProps) {
  const content = asChild ? {} : { children };
  return (
    <UIDrawerTrigger
      {...props}
      {...content}
      render={asChild ? asChildRender(children) : render}
      className={unstyled ? className : cn("ui-sheet__trigger", className)}
    />
  );
}

export type SheetCloseProps = Omit<
  ComponentProps<typeof UIDrawerClose>,
  "className" | "children"
> & {
  asChild?: boolean;
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function SheetClose({
  asChild = false,
  unstyled = false,
  className,
  children,
  render,
  ...props
}: SheetCloseProps) {
  const content = asChild ? {} : { children };
  return (
    <UIDrawerClose
      {...props}
      {...content}
      render={asChild ? asChildRender(children) : render}
      className={unstyled ? className : cn("ui-sheet__close", className)}
    />
  );
}

export type SheetOverlayProps = Omit<
  ComponentProps<typeof UIDrawerBackdrop>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
};

export function SheetOverlay({ unstyled = false, className, ...props }: SheetOverlayProps) {
  return (
    <UIDrawerBackdrop
      {...props}
      className={unstyled ? className : cn("ui-sheet__overlay", className)}
    />
  );
}

export type SheetContentProps = Omit<
  ComponentProps<typeof UIDrawerContent>,
  "className" | "children"
> & {
  /** The edge the sheet slides from; rendered as `data-side`. Set it on `Sheet` too. */
  side?: SheetSide;
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function SheetContent({
  side = "right",
  unstyled = false,
  className,
  children,
  ...props
}: SheetContentProps) {
  return (
    <>
      <SheetOverlay />
      <UIDrawerContent
        {...props}
        data-side={unstyled ? undefined : side}
        className={unstyled ? className : cn("ui-sheet__content", className)}
      >
        {children}
      </UIDrawerContent>
    </>
  );
}

export type SheetHeaderProps = ComponentProps<"div"> & {
  unstyled?: boolean;
  className?: string;
};

export function SheetHeader({ unstyled = false, className, ...props }: SheetHeaderProps) {
  return <div {...props} className={unstyled ? className : cn("ui-sheet__header", className)} />;
}

export type SheetFooterProps = ComponentProps<"div"> & {
  unstyled?: boolean;
  className?: string;
};

export function SheetFooter({ unstyled = false, className, ...props }: SheetFooterProps) {
  return <div {...props} className={unstyled ? className : cn("ui-sheet__footer", className)} />;
}

export type SheetTitleProps = Omit<
  ComponentProps<typeof UIDrawerTitle>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function SheetTitle({ unstyled = false, className, ...props }: SheetTitleProps) {
  return (
    <UIDrawerTitle {...props} className={unstyled ? className : cn("ui-sheet__title", className)} />
  );
}

export type SheetDescriptionProps = Omit<
  ComponentProps<typeof UIDrawerDescription>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function SheetDescription({ unstyled = false, className, ...props }: SheetDescriptionProps) {
  return (
    <UIDrawerDescription
      {...props}
      className={unstyled ? className : cn("ui-sheet__description", className)}
    />
  );
}
