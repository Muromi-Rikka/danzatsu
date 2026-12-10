"use client";

import { createContext, useContext, type ComponentProps, type ReactNode } from "react";
import {
  Tooltip as UITooltip,
  TooltipArrow as UITooltipArrow,
  TooltipContent as UITooltipContent,
  TooltipTrigger as UITooltipTrigger,
} from "@ui-sdk/react/tooltip";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { asChildRender } from "../lib/slot";
import "@danzatsu/agent-ui-core/css/tooltip/tooltip.css";

const TooltipProviderContext = createContext<number | undefined>(undefined);

export interface TooltipProviderProps {
  /** Milliseconds the pointer rests before a tooltip opens; defaults to 0. */
  delayDuration?: number;
  children?: ReactNode;
}

/**
 * Supplies the open delay shared by the tooltips below it. It renders no
 * element, so the tooltip behavior stays in `@ui-sdk/react`.
 */
export function TooltipProvider({ delayDuration = 0, children }: TooltipProviderProps) {
  return (
    <TooltipProviderContext.Provider value={delayDuration}>
      {children}
    </TooltipProviderContext.Provider>
  );
}

export interface TooltipProps extends Omit<ComponentProps<typeof UITooltip>, "children"> {
  children?: ReactNode;
}

export function Tooltip({ delay, ...props }: TooltipProps) {
  const inherited = useContext(TooltipProviderContext);
  return <UITooltip {...props} delay={delay ?? inherited} />;
}

export type TooltipTriggerProps = Omit<
  ComponentProps<typeof UITooltipTrigger>,
  "className" | "children"
> & {
  asChild?: boolean;
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function TooltipTrigger({
  asChild = false,
  unstyled = false,
  className,
  children,
  render,
  ...props
}: TooltipTriggerProps) {
  const content = asChild ? {} : { children };
  return (
    <UITooltipTrigger
      {...props}
      {...content}
      render={asChild ? asChildRender(children) : render}
      className={unstyled ? className : cn("ui-tooltip__trigger", className)}
    />
  );
}

export type TooltipContentProps = Omit<
  ComponentProps<typeof UITooltipContent>,
  "className" | "children"
> & {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function TooltipContent({
  unstyled = false,
  className,
  children,
  sideOffset = 0,
  ...props
}: TooltipContentProps) {
  return (
    <UITooltipContent
      {...props}
      sideOffset={sideOffset}
      className={unstyled ? className : cn("ui-tooltip__content", className)}
    >
      {children}
      <UITooltipArrow className="ui-tooltip__arrow" />
    </UITooltipContent>
  );
}
