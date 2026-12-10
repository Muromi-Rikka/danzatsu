"use client";

import type { ComponentProps, ReactNode } from "react";
import {
  Popover as UIPopover,
  PopoverContent as UIPopoverContent,
  PopoverDescription as UIPopoverDescription,
  PopoverTitle as UIPopoverTitle,
  PopoverTrigger as UIPopoverTrigger,
} from "@ui-sdk/react/popover";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { asChildRender } from "../lib/slot";
import "@danzatsu/agent-ui-core/css/popover/popover.css";

export interface PopoverProps extends Omit<ComponentProps<typeof UIPopover>, "children"> {
  children?: ReactNode;
}

/**
 * shadcn-shaped popover on the ui-sdk popover behavior: positioning, Escape,
 * outside presses and focus return come from `@ui-sdk/react`.
 */
export function Popover(props: PopoverProps) {
  return <UIPopover {...props} />;
}

export type PopoverTriggerProps = Omit<
  ComponentProps<typeof UIPopoverTrigger>,
  "className" | "children"
> & {
  asChild?: boolean;
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function PopoverTrigger({
  asChild = false,
  unstyled = false,
  className,
  children,
  render,
  ...props
}: PopoverTriggerProps) {
  const content = asChild ? {} : { children };
  return (
    <UIPopoverTrigger
      {...props}
      {...content}
      render={asChild ? asChildRender(children) : render}
      className={unstyled ? className : cn("ui-popover__trigger", className)}
    />
  );
}

export type PopoverContentProps = Omit<
  ComponentProps<typeof UIPopoverContent>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function PopoverContent({
  unstyled = false,
  className,
  children,
  inline = true,
  ...props
}: PopoverContentProps) {
  return (
    <UIPopoverContent
      {...props}
      inline={inline}
      className={unstyled ? className : cn("ui-popover__content", className)}
    >
      {children}
    </UIPopoverContent>
  );
}

export type PopoverAnchorProps = ComponentProps<"div"> & {
  unstyled?: boolean;
  className?: string;
};

/**
 * A presentational anchor. Pass its element through `PopoverContent`'s
 * `anchor` prop to position the panel against it instead of the trigger.
 */
export function PopoverAnchor({ unstyled = false, className, ...props }: PopoverAnchorProps) {
  return <div {...props} className={unstyled ? className : cn("ui-popover__anchor", className)} />;
}

export type PopoverHeaderProps = ComponentProps<"div"> & {
  unstyled?: boolean;
  className?: string;
};

export function PopoverHeader({ unstyled = false, className, ...props }: PopoverHeaderProps) {
  return <div {...props} className={unstyled ? className : cn("ui-popover__header", className)} />;
}

export type PopoverTitleProps = Omit<
  ComponentProps<typeof UIPopoverTitle>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function PopoverTitle({ unstyled = false, className, ...props }: PopoverTitleProps) {
  return (
    <UIPopoverTitle
      {...props}
      className={unstyled ? className : cn("ui-popover__title", className)}
    />
  );
}

export type PopoverDescriptionProps = Omit<
  ComponentProps<typeof UIPopoverDescription>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function PopoverDescription({
  unstyled = false,
  className,
  ...props
}: PopoverDescriptionProps) {
  return (
    <UIPopoverDescription
      {...props}
      className={unstyled ? className : cn("ui-popover__description", className)}
    />
  );
}
