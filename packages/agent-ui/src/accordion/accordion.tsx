"use client";

import type { ComponentProps, ReactNode } from "react";
import {
  Accordion as UIAccordion,
  AccordionHeader as UIAccordionHeader,
  AccordionItem as UIAccordionItem,
  AccordionPanel as UIAccordionPanel,
  AccordionTrigger as UIAccordionTrigger,
} from "@ui-sdk/react/accordion";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/accordion/accordion.css";

export type AccordionType = "single" | "multiple";

export interface AccordionProps extends Omit<
  ComponentProps<typeof UIAccordion>,
  "className" | "children"
> {
  /** Whether one item or several can be open at once. */
  type?: AccordionType;
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

/**
 * shadcn-shaped accordion on the ui-sdk accordion behavior. `type="single"`
 * maps to ui-sdk's `multiple={false}`; the open value stays an array.
 */
export function Accordion({
  type,
  unstyled = false,
  className,
  multiple,
  ...props
}: AccordionProps) {
  const isMultiple = type === undefined ? multiple : type === "multiple";
  return (
    <UIAccordion
      {...props}
      multiple={isMultiple}
      className={unstyled ? className : cn("ui-accordion", className)}
    />
  );
}

export interface AccordionItemProps extends Omit<
  ComponentProps<typeof UIAccordionItem>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function AccordionItem({ unstyled = false, className, ...props }: AccordionItemProps) {
  return (
    <UIAccordionItem
      {...props}
      className={unstyled ? className : cn("ui-accordion__item", className)}
    />
  );
}

export interface AccordionTriggerProps extends Omit<
  ComponentProps<typeof UIAccordionTrigger>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function AccordionTrigger({ unstyled = false, className, ...props }: AccordionTriggerProps) {
  return (
    <UIAccordionHeader className={unstyled ? undefined : "ui-accordion__header"}>
      <UIAccordionTrigger
        {...props}
        className={unstyled ? className : cn("ui-accordion__trigger", className)}
      />
    </UIAccordionHeader>
  );
}

export interface AccordionContentProps extends Omit<
  ComponentProps<typeof UIAccordionPanel>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function AccordionContent({ unstyled = false, className, ...props }: AccordionContentProps) {
  return (
    <UIAccordionPanel
      {...props}
      className={unstyled ? className : cn("ui-accordion__content", className)}
    />
  );
}
