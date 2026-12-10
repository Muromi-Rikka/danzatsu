"use client";

import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import {
  Accordion as UIAccordion,
  AccordionHeader as UIAccordionHeader,
  AccordionItem as UIAccordionItem,
  AccordionPanel as UIAccordionPanel,
  AccordionTrigger as UIAccordionTrigger,
} from "@ui-sdk/solid/accordion";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/accordion/accordion.css";

export type AccordionType = "single" | "multiple";

type UIAccordionProps = Parameters<typeof UIAccordion>[0];

export interface AccordionProps extends Omit<UIAccordionProps, "class"> {
  /** Whether one item or several can be open at once. */
  type?: AccordionType;
  unstyled?: boolean;
  class?: string;
}

/** shadcn-shaped accordion on the ui-sdk solid accordion behavior. */
export function Accordion(props: AccordionProps): JSX.Element {
  const rest = omit(props, "type", "multiple", "unstyled", "class");
  return (
    <UIAccordion
      {...rest}
      multiple={props.type === undefined ? props.multiple : props.type === "multiple"}
      class={props.unstyled ? props.class : cn("ui-accordion", props.class)}
    />
  );
}

type UIItemProps = Parameters<typeof UIAccordionItem>[0];

export interface AccordionItemProps extends Omit<UIItemProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function AccordionItem(props: AccordionItemProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UIAccordionItem
      {...rest}
      class={props.unstyled ? props.class : cn("ui-accordion__item", props.class)}
    />
  );
}

type UITriggerProps = Parameters<typeof UIAccordionTrigger>[0];

export interface AccordionTriggerProps extends Omit<UITriggerProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function AccordionTrigger(props: AccordionTriggerProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UIAccordionHeader class={props.unstyled ? undefined : "ui-accordion__header"}>
      <UIAccordionTrigger
        {...rest}
        class={props.unstyled ? props.class : cn("ui-accordion__trigger", props.class)}
      />
    </UIAccordionHeader>
  );
}

type UIPanelProps = Parameters<typeof UIAccordionPanel>[0];

export interface AccordionContentProps extends Omit<UIPanelProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function AccordionContent(props: AccordionContentProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UIAccordionPanel
      {...rest}
      class={props.unstyled ? props.class : cn("ui-accordion__content", props.class)}
    />
  );
}
