"use client";

import type { JSX } from "@solidjs/web";
import { createContext, omit, useContext } from "solid-js";
import {
  Tooltip as UITooltip,
  TooltipArrow as UITooltipArrow,
  TooltipContent as UITooltipContent,
  TooltipTrigger as UITooltipTrigger,
} from "@ui-sdk/solid/tooltip";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/tooltip/tooltip.css";

const TooltipProviderContext = createContext<number | null>(null);

export interface TooltipProviderProps {
  /** Milliseconds the pointer rests before a tooltip opens; defaults to 0. */
  delayDuration?: number;
  children?: JSX.Element;
}

/**
 * Supplies the open delay shared by the tooltips below it. It renders no
 * element, so the tooltip behavior stays in `@ui-sdk/solid`.
 */
export function TooltipProvider(props: TooltipProviderProps): JSX.Element {
  return (
    <TooltipProviderContext value={props.delayDuration ?? 0}>
      {props.children}
    </TooltipProviderContext>
  );
}

export interface TooltipProps extends Omit<Parameters<typeof UITooltip>[0], "children"> {
  children?: JSX.Element;
}

export function Tooltip(props: TooltipProps): JSX.Element {
  const inherited = useContext(TooltipProviderContext);
  const rest = omit(props, "delay");
  return <UITooltip {...rest} delay={props.delay ?? inherited ?? undefined} />;
}

export type TooltipTriggerProps = Omit<
  Parameters<typeof UITooltipTrigger>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function TooltipTrigger(props: TooltipTriggerProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "children");
  return (
    <UITooltipTrigger
      {...rest}
      class={props.unstyled ? props.class : cn("ui-tooltip__trigger", props.class)}
    >
      {props.children}
    </UITooltipTrigger>
  );
}

export type TooltipContentProps = Omit<
  Parameters<typeof UITooltipContent>[0],
  "class" | "children"
> & {
  unstyled?: boolean;
  class?: string;
  children?: JSX.Element;
};

export function TooltipContent(props: TooltipContentProps): JSX.Element {
  const rest = omit(props, "class", "unstyled", "children", "sideOffset");
  return (
    <UITooltipContent
      {...rest}
      sideOffset={props.sideOffset ?? 0}
      class={props.unstyled ? props.class : cn("ui-tooltip__content", props.class)}
    >
      {props.children}
      <UITooltipArrow class="ui-tooltip__arrow" />
    </UITooltipContent>
  );
}
