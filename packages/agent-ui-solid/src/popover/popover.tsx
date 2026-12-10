"use client";

import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import {
  Popover as UIPopover,
  PopoverContent as UIPopoverContent,
  PopoverDescription as UIPopoverDescription,
  PopoverTitle as UIPopoverTitle,
  PopoverTrigger as UIPopoverTrigger,
} from "@ui-sdk/solid/popover";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/popover/popover.css";

export interface PopoverProps extends Omit<Parameters<typeof UIPopover>[0], "children"> {
  children?: JSX.Element;
}

/**
 * shadcn-shaped popover on the ui-sdk popover behavior: positioning, Escape,
 * outside presses and focus return come from `@ui-sdk/solid`.
 */
export function Popover(props: PopoverProps): JSX.Element {
  return <UIPopover {...props} />;
}

export type PopoverTriggerProps = Omit<
  Parameters<typeof UIPopoverTrigger>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function PopoverTrigger(props: PopoverTriggerProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "children");
  return (
    <UIPopoverTrigger
      {...rest}
      class={props.unstyled ? props.class : cn("ui-popover__trigger", props.class)}
    >
      {props.children}
    </UIPopoverTrigger>
  );
}

export type PopoverContentProps = Omit<
  Parameters<typeof UIPopoverContent>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function PopoverContent(props: PopoverContentProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "children", "inline");
  return (
    <UIPopoverContent
      {...rest}
      inline={props.inline ?? true}
      class={props.unstyled ? props.class : cn("ui-popover__content", props.class)}
    >
      {props.children}
    </UIPopoverContent>
  );
}

export type PopoverAnchorProps = JSX.IntrinsicElements["div"] & {
  unstyled?: boolean;
  class?: string;
};

/**
 * A presentational anchor. Pass its element through `PopoverContent`'s
 * `anchor` prop to position the panel against it instead of the trigger.
 */
export function PopoverAnchor(props: PopoverAnchorProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <div {...rest} class={props.unstyled ? props.class : cn("ui-popover__anchor", props.class)} />
  );
}

export type PopoverHeaderProps = JSX.IntrinsicElements["div"] & {
  unstyled?: boolean;
  class?: string;
};

export function PopoverHeader(props: PopoverHeaderProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <div {...rest} class={props.unstyled ? props.class : cn("ui-popover__header", props.class)} />
  );
}

export type PopoverTitleProps = Omit<Parameters<typeof UIPopoverTitle>[0], "class" | "children"> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function PopoverTitle(props: PopoverTitleProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIPopoverTitle
      {...rest}
      class={props.unstyled ? props.class : cn("ui-popover__title", props.class)}
    />
  );
}

export type PopoverDescriptionProps = Omit<
  Parameters<typeof UIPopoverDescription>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function PopoverDescription(props: PopoverDescriptionProps): JSX.Element {
  const rest = omit(props, "class", "unstyled");
  return (
    <UIPopoverDescription
      {...rest}
      class={props.unstyled ? props.class : cn("ui-popover__description", props.class)}
    />
  );
}
