"use client";

import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import {
  Drawer as UIDrawer,
  DrawerBackdrop as UIDrawerBackdrop,
  DrawerClose as UIDrawerClose,
  DrawerContent as UIDrawerContent,
  DrawerDescription as UIDrawerDescription,
  DrawerTitle as UIDrawerTitle,
  DrawerTrigger as UIDrawerTrigger,
} from "@ui-sdk/solid/drawer";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/sheet/sheet.css";

export type SheetSide = "top" | "right" | "bottom" | "left";

export interface SheetProps extends Omit<Parameters<typeof UIDrawer>[0], "children"> {
  /** The edge the sheet slides from; the drawer's side is a root option. */
  side?: SheetSide;
  children?: JSX.Element;
}

/**
 * shadcn-shaped sheet on the ui-sdk drawer: a dialog that slides in from an edge.
 * Focus trapping, Escape, outside presses and dragging come from `@ui-sdk/solid`.
 */
export function Sheet(props: SheetProps): JSX.Element {
  return <UIDrawer {...props} side={props.side ?? "right"} />;
}

export type SheetTriggerProps = Omit<
  Parameters<typeof UIDrawerTrigger>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function SheetTrigger(props: SheetTriggerProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "children");
  return (
    <UIDrawerTrigger
      {...rest}
      class={props.unstyled ? props.class : cn("ui-sheet__trigger", props.class)}
    >
      {props.children}
    </UIDrawerTrigger>
  );
}

export type SheetCloseProps = Omit<Parameters<typeof UIDrawerClose>[0], "class" | "children"> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function SheetClose(props: SheetCloseProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "children");
  return (
    <UIDrawerClose
      {...rest}
      class={props.unstyled ? props.class : cn("ui-sheet__close", props.class)}
    >
      {props.children}
    </UIDrawerClose>
  );
}

export type SheetOverlayProps = Omit<
  Parameters<typeof UIDrawerBackdrop>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
};

export function SheetOverlay(props: SheetOverlayProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIDrawerBackdrop
      {...rest}
      class={props.unstyled ? props.class : cn("ui-sheet__overlay", props.class)}
    />
  );
}

export type SheetContentProps = Omit<
  Parameters<typeof UIDrawerContent>[0],
  "class" | "children"
> & {
  /** The edge the sheet slides from; rendered as `data-side`. Set it on `Sheet` too. */
  side?: SheetSide;
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function SheetContent(props: SheetContentProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "children", "side");
  return (
    <>
      <SheetOverlay />
      <UIDrawerContent
        {...rest}
        data-side={props.unstyled ? undefined : (props.side ?? "right")}
        class={props.unstyled ? props.class : cn("ui-sheet__content", props.class)}
      >
        {props.children}
      </UIDrawerContent>
    </>
  );
}

export type SheetHeaderProps = JSX.IntrinsicElements["div"] & {
  unstyled?: boolean;
  class?: string;
};

export function SheetHeader(props: SheetHeaderProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <div {...rest} class={props.unstyled ? props.class : cn("ui-sheet__header", props.class)} />
  );
}

export type SheetFooterProps = JSX.IntrinsicElements["div"] & {
  unstyled?: boolean;
  class?: string;
};

export function SheetFooter(props: SheetFooterProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <div {...rest} class={props.unstyled ? props.class : cn("ui-sheet__footer", props.class)} />
  );
}

export type SheetTitleProps = Omit<Parameters<typeof UIDrawerTitle>[0], "class" | "children"> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function SheetTitle(props: SheetTitleProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIDrawerTitle
      {...rest}
      class={props.unstyled ? props.class : cn("ui-sheet__title", props.class)}
    />
  );
}

export type SheetDescriptionProps = Omit<
  Parameters<typeof UIDrawerDescription>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function SheetDescription(props: SheetDescriptionProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIDrawerDescription
      {...rest}
      class={props.unstyled ? props.class : cn("ui-sheet__description", props.class)}
    />
  );
}
