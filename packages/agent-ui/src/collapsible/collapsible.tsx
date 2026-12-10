"use client";

import type { ComponentProps, ReactNode } from "react";
import {
  Collapsible as UICollapsible,
  CollapsiblePanel as UICollapsiblePanel,
  CollapsibleTrigger as UICollapsibleTrigger,
} from "@ui-sdk/react/collapsible";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/collapsible/collapsible.css";

export interface CollapsibleProps extends Omit<
  ComponentProps<typeof UICollapsible>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

/** shadcn-shaped collapsible on the ui-sdk collapsible behavior. */
export function Collapsible({ unstyled = false, className, ...props }: CollapsibleProps) {
  return (
    <UICollapsible {...props} className={unstyled ? className : cn("ui-collapsible", className)} />
  );
}

export interface CollapsibleTriggerProps extends Omit<
  ComponentProps<typeof UICollapsibleTrigger>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function CollapsibleTrigger({
  unstyled = false,
  className,
  ...props
}: CollapsibleTriggerProps) {
  return (
    <UICollapsibleTrigger
      {...props}
      className={unstyled ? className : cn("ui-collapsible__trigger", className)}
    />
  );
}

export interface CollapsibleContentProps extends Omit<
  ComponentProps<typeof UICollapsiblePanel>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function CollapsibleContent({
  unstyled = false,
  className,
  ...props
}: CollapsibleContentProps) {
  return (
    <UICollapsiblePanel
      {...props}
      className={unstyled ? className : cn("ui-collapsible__content", className)}
    />
  );
}
