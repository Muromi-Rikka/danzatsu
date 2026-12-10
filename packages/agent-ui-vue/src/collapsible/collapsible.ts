import { defineComponent, h, type PropType } from "vue";
import {
  Collapsible as UICollapsible,
  CollapsiblePanel as UICollapsiblePanel,
  CollapsibleTrigger as UICollapsibleTrigger,
} from "@ui-sdk/vue/collapsible";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/collapsible/collapsible.css";

export interface CollapsibleProps {
  open?: boolean;
  defaultOpen?: boolean;
  disabled?: boolean;
  onOpenChange?: (open: boolean, details: unknown) => unknown;
  onOpenChangeComplete?: (open: boolean) => void;
  unstyled?: boolean;
  className?: string;
}

export interface CollapsibleTriggerProps {
  unstyled?: boolean;
  className?: string;
}

export interface CollapsibleContentProps {
  unstyled?: boolean;
  className?: string;
}

/** shadcn-shaped collapsible on the ui-sdk collapsible behavior. */
export const Collapsible = defineComponent({
  name: "Collapsible",
  inheritAttrs: false,
  props: {
    open: { type: Boolean, default: undefined },
    defaultOpen: { type: Boolean, default: undefined },
    disabled: { type: Boolean, default: undefined },
    onOpenChange: {
      type: Function as PropType<CollapsibleProps["onOpenChange"]>,
      default: undefined,
    },
    onOpenChangeComplete: {
      type: Function as PropType<CollapsibleProps["onOpenChangeComplete"]>,
      default: undefined,
    },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      return h(
        UICollapsible,
        {
          ...rest,
          open: props.open,
          defaultOpen: props.defaultOpen,
          disabled: props.disabled,
          onOpenChange: props.onOpenChange,
          onOpenChangeComplete: props.onOpenChangeComplete,
          class: props.unstyled
            ? cn(props.className, attrClass as string | undefined)
            : cn("ui-collapsible", props.className, attrClass as string | undefined),
        },
        slots,
      );
    };
  },
});

export const CollapsibleTrigger = defineComponent({
  name: "CollapsibleTrigger",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      return h(
        UICollapsibleTrigger,
        {
          ...rest,
          class: props.unstyled
            ? cn(props.className, attrClass as string | undefined)
            : cn("ui-collapsible__trigger", props.className, attrClass as string | undefined),
        },
        slots,
      );
    };
  },
});

export const CollapsibleContent = defineComponent({
  name: "CollapsibleContent",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      return h(
        UICollapsiblePanel,
        {
          ...rest,
          class: props.unstyled
            ? cn(props.className, attrClass as string | undefined)
            : cn("ui-collapsible__content", props.className, attrClass as string | undefined),
        },
        slots,
      );
    };
  },
});
