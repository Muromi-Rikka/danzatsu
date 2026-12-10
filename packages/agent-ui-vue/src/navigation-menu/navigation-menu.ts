import { defineComponent, h, type PropType } from "vue";
import {
  NavigationMenu as UINavigationMenu,
  NavigationMenuContent as UINavigationMenuContent,
  NavigationMenuIndicator as UINavigationMenuIndicator,
  NavigationMenuItem as UINavigationMenuItem,
  NavigationMenuLink as UINavigationMenuLink,
  NavigationMenuList as UINavigationMenuList,
  NavigationMenuTrigger as UINavigationMenuTrigger,
  NavigationMenuViewport as UINavigationMenuViewport,
} from "@ui-sdk/vue/navigation-menu";
import type {
  NavigationMenuController,
  NavigationMenuOrientation,
} from "@ui-sdk/vue/navigation-menu";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/navigation-menu/navigation-menu.css";

export interface NavigationMenuProps {
  unstyled?: boolean;
  className?: string;
  value?: string | null;
  defaultValue?: string | null;
  delay?: number;
  closeDelay?: number;
  openOnHover?: boolean;
  closeOnSelect?: boolean;
  orientation?: NavigationMenuOrientation;
  controller?: NavigationMenuController;
  container?: Element | DocumentFragment | null;
  onValueChange?: (value: string | null, details: unknown) => unknown;
  onOpenChangeComplete?: (open: boolean) => unknown;
}

export const NavigationMenu = defineComponent({
  name: "NavigationMenu",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    value: { type: String as PropType<string | null>, default: undefined },
    defaultValue: { type: String as PropType<string | null>, default: undefined },
    delay: { type: Number, default: undefined },
    closeDelay: { type: Number, default: undefined },
    openOnHover: { type: Boolean, default: undefined },
    closeOnSelect: { type: Boolean, default: undefined },
    orientation: { type: String as PropType<NavigationMenuOrientation>, default: undefined },
    controller: { type: Object as PropType<NavigationMenuController>, default: undefined },
    container: { type: Object as PropType<Element | DocumentFragment | null>, default: undefined },
    onValueChange: {
      type: Function as PropType<(value: string | null, details: unknown) => unknown>,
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
        : cn("ui-navigation-menu", props.className, attrClass as string | undefined);
      return h(
        UINavigationMenu,
        {
          ...rest,
          value: props.value,
          defaultValue: props.defaultValue,
          delay: props.delay,
          closeDelay: props.closeDelay,
          openOnHover: props.openOnHover,
          closeOnSelect: props.closeOnSelect,
          orientation: props.orientation,
          controller: props.controller,
          container: props.container,
          onValueChange: props.onValueChange,
          onOpenChangeComplete: props.onOpenChangeComplete,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export type NavigationMenuListProps = {
  unstyled?: boolean;
  className?: string;
};

export const NavigationMenuList = defineComponent({
  name: "NavigationMenuList",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-navigation-menu__list", props.className, attrClass as string | undefined);
      return h(UINavigationMenuList, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export type NavigationMenuItemProps = {
  unstyled?: boolean;
  className?: string;
  value?: string;
};

export const NavigationMenuItem = defineComponent({
  name: "NavigationMenuItem",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    value: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-navigation-menu__item", props.className, attrClass as string | undefined);
      return h(
        UINavigationMenuItem,
        { ...rest, value: props.value, class: classValue || undefined },
        slots,
      );
    };
  },
});

export type NavigationMenuTriggerProps = {
  unstyled?: boolean;
  className?: string;
  value?: string;
  disabled?: boolean;
};

export const NavigationMenuTrigger = defineComponent({
  name: "NavigationMenuTrigger",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    value: { type: String, default: undefined },
    disabled: { type: Boolean, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-navigation-menu__trigger", props.className, attrClass as string | undefined);
      return h(
        UINavigationMenuTrigger,
        {
          ...rest,
          value: props.value,
          disabled: props.disabled,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export type NavigationMenuContentProps = {
  unstyled?: boolean;
  className?: string;
  keepMounted?: boolean;
  hiddenUntilFound?: boolean;
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
  sideOffset?: number;
  alignOffset?: number;
  collisionPadding?: number;
  arrowPadding?: number;
  anchor?: unknown;
  container?: Element | DocumentFragment | null;
};

export const NavigationMenuContent = defineComponent({
  name: "NavigationMenuContent",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    keepMounted: { type: Boolean, default: undefined },
    hiddenUntilFound: { type: Boolean, default: undefined },
    side: { type: String as PropType<"top" | "right" | "bottom" | "left">, default: undefined },
    align: { type: String as PropType<"start" | "center" | "end">, default: undefined },
    sideOffset: { type: Number, default: undefined },
    alignOffset: { type: Number, default: undefined },
    collisionPadding: { type: Number, default: undefined },
    arrowPadding: { type: Number, default: undefined },
    anchor: { type: null, default: undefined },
    container: { type: Object as PropType<Element | DocumentFragment | null>, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-navigation-menu__content", props.className, attrClass as string | undefined);
      return h(
        UINavigationMenuContent,
        {
          ...rest,
          keepMounted: props.keepMounted,
          hiddenUntilFound: props.hiddenUntilFound,
          side: props.side,
          align: props.align,
          sideOffset: props.sideOffset,
          alignOffset: props.alignOffset,
          collisionPadding: props.collisionPadding,
          arrowPadding: props.arrowPadding,
          anchor: props.anchor,
          container: props.container,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export type NavigationMenuLinkProps = {
  unstyled?: boolean;
  className?: string;
  current?: boolean;
  closeOnSelect?: boolean;
};

export const NavigationMenuLink = defineComponent({
  name: "NavigationMenuLink",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    current: { type: Boolean, default: undefined },
    closeOnSelect: { type: Boolean, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-navigation-menu__link", props.className, attrClass as string | undefined);
      return h(
        UINavigationMenuLink,
        {
          ...rest,
          current: props.current,
          closeOnSelect: props.closeOnSelect,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export type NavigationMenuViewportProps = {
  unstyled?: boolean;
  className?: string;
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
  sideOffset?: number;
  alignOffset?: number;
  collisionPadding?: number;
  arrowPadding?: number;
  anchor?: unknown;
  container?: Element | DocumentFragment | null;
};

export const NavigationMenuViewport = defineComponent({
  name: "NavigationMenuViewport",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    side: { type: String as PropType<"top" | "right" | "bottom" | "left">, default: undefined },
    align: { type: String as PropType<"start" | "center" | "end">, default: undefined },
    sideOffset: { type: Number, default: undefined },
    alignOffset: { type: Number, default: undefined },
    collisionPadding: { type: Number, default: undefined },
    arrowPadding: { type: Number, default: undefined },
    anchor: { type: null, default: undefined },
    container: { type: Object as PropType<Element | DocumentFragment | null>, default: undefined },
  },
  setup(props, { attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-navigation-menu__viewport", props.className, attrClass as string | undefined);
      return h(UINavigationMenuViewport, {
        ...rest,
        side: props.side,
        align: props.align,
        sideOffset: props.sideOffset,
        alignOffset: props.alignOffset,
        collisionPadding: props.collisionPadding,
        arrowPadding: props.arrowPadding,
        anchor: props.anchor,
        container: props.container,
        class: classValue || undefined,
      });
    };
  },
});

export type NavigationMenuIndicatorProps = {
  unstyled?: boolean;
  className?: string;
};

export const NavigationMenuIndicator = defineComponent({
  name: "NavigationMenuIndicator",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-navigation-menu__indicator", props.className, attrClass as string | undefined);
      return h(UINavigationMenuIndicator, { ...rest, class: classValue || undefined });
    };
  },
});
