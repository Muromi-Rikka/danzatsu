import { defineComponent, h, type PropType } from "vue";
import {
  Accordion as UIAccordion,
  AccordionHeader as UIAccordionHeader,
  AccordionItem as UIAccordionItem,
  AccordionPanel as UIAccordionPanel,
  AccordionTrigger as UIAccordionTrigger,
} from "@ui-sdk/vue/accordion";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/accordion/accordion.css";

export type AccordionType = "single" | "multiple";

export interface AccordionProps {
  /** Whether one item or several can be open at once. */
  type?: AccordionType;
  unstyled?: boolean;
  className?: string;
  multiple?: boolean;
  value?: string[];
  defaultValue?: string[];
  collapsible?: boolean;
  disabled?: boolean;
  keepMounted?: boolean;
  hiddenUntilFound?: boolean;
  onValueChange?: (value: string[], details: unknown) => unknown;
}

/**
 * shadcn-shaped accordion on the ui-sdk accordion behavior. `type="single"`
 * maps to ui-sdk's `multiple={false}`; the open value stays an array.
 */
export const Accordion = defineComponent({
  name: "Accordion",
  inheritAttrs: false,
  props: {
    type: { type: String as PropType<AccordionType>, default: undefined },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    multiple: { type: Boolean, default: undefined },
    value: { type: Array as PropType<string[]>, default: undefined },
    defaultValue: { type: Array as PropType<string[]>, default: undefined },
    collapsible: { type: Boolean, default: undefined },
    disabled: { type: Boolean, default: undefined },
    keepMounted: { type: Boolean, default: undefined },
    hiddenUntilFound: { type: Boolean, default: undefined },
    onValueChange: {
      type: Function as PropType<(value: string[], details: unknown) => unknown>,
      default: undefined,
    },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const isMultiple = props.type === undefined ? props.multiple : props.type === "multiple";
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-accordion", props.className, attrClass as string | undefined);
      return h(
        UIAccordion,
        {
          ...rest,
          value: props.value,
          defaultValue: props.defaultValue,
          multiple: isMultiple,
          collapsible: props.collapsible,
          disabled: props.disabled,
          keepMounted: props.keepMounted,
          hiddenUntilFound: props.hiddenUntilFound,
          onValueChange: props.onValueChange,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export interface AccordionItemProps {
  value?: string;
  disabled?: boolean;
  unstyled?: boolean;
  className?: string;
  onOpenChange?: (open: boolean, details: unknown) => unknown;
  onOpenChangeComplete?: (open: boolean) => unknown;
}

export const AccordionItem = defineComponent({
  name: "AccordionItem",
  inheritAttrs: false,
  props: {
    value: { type: String, default: undefined },
    disabled: { type: Boolean, default: undefined },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    onOpenChange: {
      type: Function as PropType<(open: boolean, details: unknown) => unknown>,
      default: undefined,
    },
    onOpenChangeComplete: {
      type: Function as PropType<(open: boolean) => unknown>,
      default: undefined,
    },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-accordion__item", props.className, attrClass as string | undefined);
      return h(
        UIAccordionItem,
        {
          ...rest,
          value: props.value,
          disabled: props.disabled,
          onOpenChange: props.onOpenChange,
          onOpenChangeComplete: props.onOpenChangeComplete,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export interface AccordionTriggerProps {
  disabled?: boolean;
  value?: string;
  unstyled?: boolean;
  className?: string;
}

export const AccordionTrigger = defineComponent({
  name: "AccordionTrigger",
  inheritAttrs: false,
  props: {
    disabled: { type: Boolean, default: undefined },
    value: { type: String, default: undefined },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const triggerClass = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-accordion__trigger", props.className, attrClass as string | undefined);
      return h(
        UIAccordionHeader,
        { class: props.unstyled ? undefined : "ui-accordion__header" },
        {
          default: () =>
            h(
              UIAccordionTrigger,
              {
                ...rest,
                value: props.value,
                disabled: props.disabled,
                class: triggerClass || undefined,
              },
              slots,
            ),
        },
      );
    };
  },
});

export interface AccordionContentProps {
  keepMounted?: boolean;
  hiddenUntilFound?: boolean;
  unstyled?: boolean;
  className?: string;
}

export const AccordionContent = defineComponent({
  name: "AccordionContent",
  inheritAttrs: false,
  props: {
    keepMounted: { type: Boolean, default: undefined },
    hiddenUntilFound: { type: Boolean, default: undefined },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-accordion__content", props.className, attrClass as string | undefined);
      return h(
        UIAccordionPanel,
        {
          ...rest,
          keepMounted: props.keepMounted,
          hiddenUntilFound: props.hiddenUntilFound,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});
