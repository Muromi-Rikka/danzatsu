import { defineComponent, h, inject, provide, type InjectionKey, type PropType } from "vue";
import {
  Menubar as UIMenubar,
  type MenubarController,
  type MenubarOrientation,
} from "@ui-sdk/vue/menubar";
import {
  Menu as UIMenu,
  MenuCheckboxItem as UIMenuCheckboxItem,
  MenuContent as UIMenuContent,
  MenuGroup as UIMenuGroup,
  MenuItem as UIMenuItem,
  MenuItemIndicator as UIMenuItemIndicator,
  MenuRadioGroup as UIMenuRadioGroup,
  MenuRadioItem as UIMenuRadioItem,
  MenuSeparator as UIMenuSeparator,
  MenuShortcut as UIMenuShortcut,
  MenuSub as UIMenuSub,
  MenuSubContent as UIMenuSubContent,
  MenuSubTrigger as UIMenuSubTrigger,
  MenuTrigger as UIMenuTrigger,
} from "@ui-sdk/vue/menu";
import type {
  MenuContentProps as UIMenuContentProps,
  MenuController,
  MenuData,
} from "@ui-sdk/vue/menu";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/menubar/menubar.css";

export type MenubarVariant = "default" | "destructive";

export interface MenubarProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
  orientation?: MenubarOrientation;
  loop?: boolean;
  disabled?: boolean;
  modal?: boolean | "pointer";
  controller?: MenubarController;
  debug?: boolean;
}

type MenubarPortalDefaults = {
  container?: Element | DocumentFragment | null;
};

const menubarPortalKey: InjectionKey<() => MenubarPortalDefaults> = Symbol("dz-menubar-portal");

export interface MenubarPortalProps {
  /** Renders the menu popup into this element instead of in place. */
  container?: Element | DocumentFragment | null;
}

/**
 * shadcn-shaped menubar on the ui-sdk menubar behavior: one tab stop, arrow
 * keys between triggers and between open menus come from `@ui-sdk/vue`.
 */
export const Menubar = defineComponent({
  name: "Menubar",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    orientation: { type: String as PropType<MenubarOrientation>, default: undefined },
    loop: { type: Boolean, default: undefined },
    disabled: { type: Boolean, default: undefined },
    modal: { type: [Boolean, String] as PropType<boolean | "pointer">, default: undefined },
    controller: { type: Object as PropType<MenubarController>, default: undefined },
    debug: { type: Boolean, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-menubar", props.className, attrClass as string | undefined);
      return h(
        UIMenubar,
        {
          ...rest,
          orientation: props.orientation,
          loop: props.loop,
          disabled: props.disabled,
          modal: props.modal,
          controller: props.controller,
          debug: props.debug,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export const MenubarPortal = defineComponent({
  name: "MenubarPortal",
  inheritAttrs: false,
  props: {
    container: { type: Object as PropType<Element | DocumentFragment | null>, default: undefined },
  },
  setup(props, { slots }) {
    provide(menubarPortalKey, () => ({ container: props.container }));
    return () => (slots.default ? slots.default() : null);
  },
});

export type MenubarMenuProps = {
  open?: boolean;
  modelValue?: boolean;
  defaultOpen?: boolean;
  items?: MenuData;
  itemShortcuts?: boolean;
  loop?: boolean;
  delay?: number;
  presentation?: "auto" | "popover" | "sheet";
  modal?: boolean | "pointer";
  controller?: MenuController<any>;
  dismissible?: boolean;
  pendingAnnouncement?: string;
  debug?: boolean;
  container?: Element | DocumentFragment | null;
  onAction?: (value: string, details: unknown) => unknown;
  onOpenChange?: (open: boolean, details: unknown) => unknown;
  onOpenChangeComplete?: (open: boolean) => unknown;
  onDismissAttempt?: (details: unknown) => unknown;
  onPayloadChange?: (payload: unknown, details: unknown) => unknown;
  onCheckedChange?: (checked: boolean, details: unknown) => unknown;
  onValueChange?: (value: string, details: unknown) => unknown;
};

export const MenubarMenu = defineComponent({
  name: "MenubarMenu",
  inheritAttrs: false,
  props: {
    open: { type: Boolean, default: undefined },
    modelValue: { type: Boolean, default: undefined },
    defaultOpen: { type: Boolean, default: undefined },
    items: { type: Object as PropType<MenuData>, default: undefined },
    itemShortcuts: { type: Boolean, default: undefined },
    loop: { type: Boolean, default: undefined },
    delay: { type: Number, default: undefined },
    presentation: { type: String as PropType<"auto" | "popover" | "sheet">, default: undefined },
    modal: { type: [Boolean, String] as PropType<boolean | "pointer">, default: undefined },
    controller: { type: Object as PropType<MenuController<any>>, default: undefined },
    dismissible: { type: Boolean, default: undefined },
    pendingAnnouncement: { type: String, default: undefined },
    debug: { type: Boolean, default: undefined },
    container: { type: Object as PropType<Element | DocumentFragment | null>, default: undefined },
    onAction: {
      type: Function as PropType<(value: string, details: unknown) => unknown>,
      default: undefined,
    },
    onOpenChange: {
      type: Function as PropType<(open: boolean, details: unknown) => unknown>,
      default: undefined,
    },
    onOpenChangeComplete: {
      type: Function as PropType<(open: boolean) => unknown>,
      default: undefined,
    },
    onDismissAttempt: {
      type: Function as PropType<(details: unknown) => unknown>,
      default: undefined,
    },
    onPayloadChange: {
      type: Function as PropType<(payload: unknown, details: unknown) => unknown>,
      default: undefined,
    },
    onCheckedChange: {
      type: Function as PropType<(checked: boolean, details: unknown) => unknown>,
      default: undefined,
    },
    onValueChange: {
      type: Function as PropType<(value: string, details: unknown) => unknown>,
      default: undefined,
    },
  },
  setup(props, { slots, attrs }) {
    return () =>
      h(
        UIMenu,
        {
          ...attrs,
          open: props.open,
          modelValue: props.modelValue,
          defaultOpen: props.defaultOpen,
          items: props.items,
          itemShortcuts: props.itemShortcuts,
          loop: props.loop,
          delay: props.delay,
          presentation: props.presentation,
          modal: props.modal,
          controller: props.controller,
          dismissible: props.dismissible,
          pendingAnnouncement: props.pendingAnnouncement,
          debug: props.debug,
          container: props.container,
          onAction: props.onAction,
          onOpenChange: props.onOpenChange,
          onOpenChangeComplete: props.onOpenChangeComplete,
          onDismissAttempt: props.onDismissAttempt,
          onPayloadChange: props.onPayloadChange,
          onCheckedChange: props.onCheckedChange,
          onValueChange: props.onValueChange,
        },
        slots,
      );
  },
});

export type MenubarTriggerProps = {
  asChild?: boolean;
  unstyled?: boolean;
  className?: string;
  disabled?: boolean;
  focusableWhenDisabled?: boolean;
  payload?: unknown;
  shortcut?: string;
  controller?: MenuController<any>;
};

export const MenubarTrigger = defineComponent({
  name: "MenubarTrigger",
  inheritAttrs: false,
  props: {
    asChild: { type: Boolean, default: false },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    disabled: { type: Boolean, default: undefined },
    focusableWhenDisabled: { type: Boolean, default: undefined },
    payload: { type: null, default: undefined },
    shortcut: { type: String, default: undefined },
    controller: { type: Object as PropType<MenuController<any>>, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-menubar__trigger", props.className, attrClass as string | undefined);
      return h(
        UIMenuTrigger,
        {
          ...rest,
          disabled: props.disabled,
          focusableWhenDisabled: props.focusableWhenDisabled,
          payload: props.payload,
          shortcut: props.shortcut,
          controller: props.controller,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export type MenubarContentProps = {
  unstyled?: boolean;
  className?: string;
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
  sideOffset?: number;
  alignOffset?: number;
  collisionPadding?: number;
  arrowPadding?: number;
  anchor?: unknown;
  finalFocus?: unknown;
  keepMounted?: boolean;
  container?: Element | DocumentFragment | null;
};

export const MenubarContent = defineComponent({
  name: "MenubarContent",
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
    finalFocus: {
      type: [String, Function] as PropType<unknown>,
      default: undefined,
    },
    keepMounted: { type: Boolean, default: undefined },
    container: { type: Object as PropType<Element | DocumentFragment | null>, default: undefined },
  },
  setup(props, { slots, attrs }) {
    const defaults = inject<() => MenubarPortalDefaults>(menubarPortalKey, () => ({}));
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-menubar__content", props.className, attrClass as string | undefined);
      return h(
        UIMenuContent,
        {
          ...rest,
          side: props.side,
          align: props.align,
          sideOffset: props.sideOffset,
          alignOffset: props.alignOffset,
          collisionPadding: props.collisionPadding,
          arrowPadding: props.arrowPadding,
          anchor: props.anchor,
          finalFocus: props.finalFocus,
          keepMounted: props.keepMounted,
          container: props.container ?? defaults().container,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export type MenubarGroupProps = {
  unstyled?: boolean;
  className?: string;
};

export const MenubarGroup = defineComponent({
  name: "MenubarGroup",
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
        : cn("ui-menubar__group", props.className, attrClass as string | undefined);
      return h(UIMenuGroup, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export type MenubarLabelProps = {
  inset?: boolean;
  unstyled?: boolean;
  className?: string;
};

export const MenubarLabel = defineComponent({
  name: "MenubarLabel",
  inheritAttrs: false,
  props: {
    inset: { type: Boolean, default: false },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-menubar__label", props.className, attrClass as string | undefined);
      return h(
        "div",
        {
          ...rest,
          "data-inset": props.inset ? "true" : undefined,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export type MenubarItemProps = {
  variant?: MenubarVariant;
  inset?: boolean;
  unstyled?: boolean;
  className?: string;
  value?: string;
  label?: string;
  disabled?: boolean;
  shortcut?: string;
  closeOnSelect?: boolean;
  onSelect?: (event: Event) => unknown;
};

export const MenubarItem = defineComponent({
  name: "MenubarItem",
  inheritAttrs: false,
  props: {
    variant: { type: String as PropType<MenubarVariant>, default: "default" },
    inset: { type: Boolean, default: false },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    value: { type: String, default: undefined },
    label: { type: String, default: undefined },
    disabled: { type: Boolean, default: undefined },
    shortcut: { type: String, default: undefined },
    closeOnSelect: { type: Boolean, default: undefined },
    onSelect: {
      type: Function as PropType<(event: Event) => unknown>,
      default: undefined,
    },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const styled = !props.unstyled;
      const classValue = styled
        ? cn("ui-menubar__item", props.className, attrClass as string | undefined)
        : cn(props.className, attrClass as string | undefined);
      return h(
        UIMenuItem,
        {
          ...rest,
          value: props.value,
          label: props.label,
          disabled: props.disabled,
          shortcut: props.shortcut,
          closeOnSelect: props.closeOnSelect,
          destructive: props.variant === "destructive",
          onSelect: props.onSelect,
          "data-variant": styled ? props.variant : undefined,
          "data-inset": props.inset ? "true" : undefined,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export type MenubarCheckboxItemProps = {
  inset?: boolean;
  unstyled?: boolean;
  className?: string;
  value: string;
  label?: string;
  disabled?: boolean;
  checked?: boolean;
  modelValue?: boolean;
  defaultChecked?: boolean;
  closeOnSelect?: boolean;
  onCheckedChange?: (checked: boolean, details: unknown) => unknown;
};

export const MenubarCheckboxItem = defineComponent({
  name: "MenubarCheckboxItem",
  inheritAttrs: false,
  props: {
    inset: { type: Boolean, default: false },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    value: { type: String, required: true },
    label: { type: String, default: undefined },
    disabled: { type: Boolean, default: undefined },
    checked: { type: Boolean, default: undefined },
    modelValue: { type: Boolean, default: undefined },
    defaultChecked: { type: Boolean, default: undefined },
    closeOnSelect: { type: Boolean, default: undefined },
    onCheckedChange: {
      type: Function as PropType<(checked: boolean, details: unknown) => unknown>,
      default: undefined,
    },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn(
            "ui-menubar__item ui-menubar__checkbox-item",
            props.className,
            attrClass as string | undefined,
          );
      return h(
        UIMenuCheckboxItem,
        {
          ...rest,
          value: props.value,
          label: props.label,
          disabled: props.disabled,
          checked: props.checked,
          modelValue: props.modelValue,
          defaultChecked: props.defaultChecked,
          closeOnSelect: props.closeOnSelect,
          onCheckedChange: props.onCheckedChange,
          "data-inset": props.inset ? "true" : undefined,
          class: classValue || undefined,
        },
        {
          default: () => [
            h(UIMenuItemIndicator, { class: "ui-menubar__indicator" }),
            ...(slots.default ? slots.default() : []),
          ],
        },
      );
    };
  },
});

export type MenubarRadioGroupProps = {
  unstyled?: boolean;
  className?: string;
  name?: string;
  value?: string | null;
  modelValue?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string, details: unknown) => unknown;
};

export const MenubarRadioGroup = defineComponent({
  name: "MenubarRadioGroup",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    name: { type: String, default: undefined },
    value: { type: String as PropType<string | null>, default: undefined },
    modelValue: { type: String as PropType<string | null>, default: undefined },
    defaultValue: { type: String as PropType<string | null>, default: undefined },
    onValueChange: {
      type: Function as PropType<(value: string, details: unknown) => unknown>,
      default: undefined,
    },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-menubar__radio-group", props.className, attrClass as string | undefined);
      return h(
        UIMenuRadioGroup,
        {
          ...rest,
          name: props.name,
          value: props.value,
          modelValue: props.modelValue,
          defaultValue: props.defaultValue,
          onValueChange: props.onValueChange,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export type MenubarRadioItemProps = {
  inset?: boolean;
  unstyled?: boolean;
  className?: string;
  value: string;
  label?: string;
  disabled?: boolean;
  closeOnSelect?: boolean;
};

export const MenubarRadioItem = defineComponent({
  name: "MenubarRadioItem",
  inheritAttrs: false,
  props: {
    inset: { type: Boolean, default: false },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    value: { type: String, required: true },
    label: { type: String, default: undefined },
    disabled: { type: Boolean, default: undefined },
    closeOnSelect: { type: Boolean, default: true },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn(
            "ui-menubar__item ui-menubar__radio-item",
            props.className,
            attrClass as string | undefined,
          );
      return h(
        UIMenuRadioItem,
        {
          ...rest,
          value: props.value,
          label: props.label,
          disabled: props.disabled,
          closeOnSelect: props.closeOnSelect,
          "data-inset": props.inset ? "true" : undefined,
          class: classValue || undefined,
        },
        {
          default: () => [
            h(UIMenuItemIndicator, { class: "ui-menubar__indicator" }),
            ...(slots.default ? slots.default() : []),
          ],
        },
      );
    };
  },
});

export type MenubarSeparatorProps = {
  unstyled?: boolean;
  className?: string;
};

export const MenubarSeparator = defineComponent({
  name: "MenubarSeparator",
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
        : cn("ui-menubar__separator", props.className, attrClass as string | undefined);
      return h(UIMenuSeparator, { ...rest, class: classValue || undefined });
    };
  },
});

export type MenubarShortcutProps = {
  unstyled?: boolean;
  className?: string;
};

export const MenubarShortcut = defineComponent({
  name: "MenubarShortcut",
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
        : cn("ui-menubar__shortcut", props.className, attrClass as string | undefined);
      return h(UIMenuShortcut, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export type MenubarSubProps = {
  open?: boolean;
  modelValue?: boolean;
  defaultOpen?: boolean;
  delay?: number;
  loop?: boolean;
  controller?: MenuController<any>;
  debug?: boolean;
  onOpenChange?: (open: boolean, details: unknown) => unknown;
  onOpenChangeComplete?: (open: boolean) => unknown;
};

export const MenubarSub = defineComponent({
  name: "MenubarSub",
  inheritAttrs: false,
  props: {
    open: { type: Boolean, default: undefined },
    modelValue: { type: Boolean, default: undefined },
    defaultOpen: { type: Boolean, default: undefined },
    delay: { type: Number, default: undefined },
    loop: { type: Boolean, default: undefined },
    controller: { type: Object as PropType<MenuController<any>>, default: undefined },
    debug: { type: Boolean, default: undefined },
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
    return () =>
      h(
        UIMenuSub,
        {
          ...attrs,
          open: props.open,
          modelValue: props.modelValue,
          defaultOpen: props.defaultOpen,
          delay: props.delay,
          loop: props.loop,
          controller: props.controller,
          debug: props.debug,
          onOpenChange: props.onOpenChange,
          onOpenChangeComplete: props.onOpenChangeComplete,
        },
        slots,
      );
  },
});

export type MenubarSubTriggerProps = {
  inset?: boolean;
  unstyled?: boolean;
  className?: string;
  disabled?: boolean;
};

export const MenubarSubTrigger = defineComponent({
  name: "MenubarSubTrigger",
  inheritAttrs: false,
  props: {
    inset: { type: Boolean, default: false },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    disabled: { type: Boolean, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-menubar__sub-trigger", props.className, attrClass as string | undefined);
      return h(
        UIMenuSubTrigger,
        {
          ...rest,
          disabled: props.disabled,
          "data-inset": props.inset ? "true" : undefined,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export type MenubarSubContentProps = {
  unstyled?: boolean;
  className?: string;
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
  sideOffset?: number;
  alignOffset?: number;
  collisionPadding?: number;
  arrowPadding?: number;
  anchor?: unknown;
  finalFocus?: unknown;
  keepMounted?: boolean;
  container?: Element | DocumentFragment | null;
};

export const MenubarSubContent = defineComponent({
  name: "MenubarSubContent",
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
    finalFocus: {
      type: [String, Function] as PropType<unknown>,
      default: undefined,
    },
    keepMounted: { type: Boolean, default: undefined },
    container: { type: Object as PropType<Element | DocumentFragment | null>, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-menubar__sub-content", props.className, attrClass as string | undefined);
      return h(
        UIMenuSubContent,
        {
          ...rest,
          side: props.side,
          align: props.align,
          sideOffset: props.sideOffset,
          alignOffset: props.alignOffset,
          collisionPadding: props.collisionPadding,
          arrowPadding: props.arrowPadding,
          anchor: props.anchor,
          finalFocus: props.finalFocus,
          keepMounted: props.keepMounted,
          container: props.container,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});
