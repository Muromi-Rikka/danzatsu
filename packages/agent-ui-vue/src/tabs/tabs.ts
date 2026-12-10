import { defineComponent, h, type PropType } from "vue";
import {
  Tabs as UITabs,
  TabsList as UITabsList,
  TabsPanel as UITabsPanel,
  TabsTab as UITabsTab,
} from "@ui-sdk/vue/tabs";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/tabs/tabs.css";

export type TabsListVariant = "default" | "line";

export interface TabsProps {
  unstyled?: boolean;
  className?: string;
  value?: string | null;
  defaultValue?: string | null;
  orientation?: "horizontal" | "vertical";
  activation?: "manual" | "automatic";
  loop?: boolean;
  hiddenUntilFound?: boolean;
  onValueChange?: (value: string | null, details?: unknown) => unknown;
}

/**
 * shadcn-shaped tabs on the ui-sdk tabs behavior: roving focus, arrow-key
 * activation, and panel wiring come from `@ui-sdk/vue`.
 */
export const Tabs = defineComponent({
  name: "Tabs",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    value: { type: String as PropType<string | null>, default: undefined },
    defaultValue: { type: String as PropType<string | null>, default: undefined },
    orientation: { type: String as PropType<"horizontal" | "vertical">, default: undefined },
    activation: { type: String as PropType<"manual" | "automatic">, default: undefined },
    loop: { type: Boolean, default: undefined },
    hiddenUntilFound: { type: Boolean, default: undefined },
    onValueChange: {
      type: Function as PropType<(value: string | null, details?: unknown) => unknown>,
      default: undefined,
    },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-tabs", props.className, attrClass as string | undefined);
      return h(
        UITabs,
        {
          ...rest,
          value: props.value,
          defaultValue: props.defaultValue,
          orientation: props.orientation,
          activation: props.activation,
          loop: props.loop,
          hiddenUntilFound: props.hiddenUntilFound,
          onValueChange: props.onValueChange,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export interface TabsListProps {
  /** Visual treatment of the track; rendered as `data-variant`. */
  variant?: TabsListVariant;
  unstyled?: boolean;
  className?: string;
}

export const TabsList = defineComponent({
  name: "TabsList",
  inheritAttrs: false,
  props: {
    variant: { type: String as PropType<TabsListVariant>, default: "default" },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-tabs__list", props.className, attrClass as string | undefined);
      return h(
        UITabsList,
        {
          ...rest,
          "data-variant": props.unstyled ? undefined : props.variant,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export interface TabsTriggerProps {
  value?: string;
  disabled?: boolean;
  unstyled?: boolean;
  className?: string;
}

export const TabsTrigger = defineComponent({
  name: "TabsTrigger",
  inheritAttrs: false,
  props: {
    value: { type: String, default: undefined },
    disabled: { type: Boolean, default: undefined },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-tabs__trigger", props.className, attrClass as string | undefined);
      return h(
        UITabsTab,
        {
          ...rest,
          value: props.value,
          disabled: props.disabled,
          class: classValue || undefined,
        } as never,
        slots,
      );
    };
  },
});

export interface TabsContentProps {
  value?: string;
  unstyled?: boolean;
  className?: string;
}

export const TabsContent = defineComponent({
  name: "TabsContent",
  inheritAttrs: false,
  props: {
    value: { type: String, default: undefined },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-tabs__content", props.className, attrClass as string | undefined);
      return h(
        UITabsPanel,
        { ...rest, value: props.value, class: classValue || undefined } as never,
        slots,
      );
    };
  },
});
