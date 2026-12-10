import { defineComponent, h, inject, provide, type InjectionKey, type PropType } from "vue";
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
import "@danzatsu/agent-ui-core/css/dropdown-menu/dropdown-menu.css";

export type DropdownMenuVariant = "default" | "destructive";

export interface DropdownMenuProps {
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
}

type DropdownMenuPortalDefaults = {
  container?: Element | DocumentFragment | null;
};

const dropdownMenuPortalKey: InjectionKey<() => DropdownMenuPortalDefaults> =
  Symbol("dz-dropdown-menu-portal");

export interface DropdownMenuPortalProps {
  /** Renders the menu popup into this element instead of in place. */
  container?: Element | DocumentFragment | null;
}

/**
 * shadcn-shaped dropdown menu on the ui-sdk menu behavior: focus, arrow keys,
 * typeahead, dismissal and focus return come from `@ui-sdk/vue`.
 */
export const DropdownMenu = defineComponent({
  name: "DropdownMenu",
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

/**
 * Supplies the `container` default to the menu content below it. It renders
 * no element of its own, so it can wrap the trigger and content.
 */
export const DropdownMenuPortal = defineComponent({
  name: "DropdownMenuPortal",
  inheritAttrs: false,
  props: {
    container: { type: Object as PropType<Element | DocumentFragment | null>, default: undefined },
  },
  setup(props, { slots }) {
    provide(dropdownMenuPortalKey, () => ({ container: props.container }));
    return () => (slots.default ? slots.default() : null);
  },
});

export type DropdownMenuTriggerProps = {
  asChild?: boolean;
  unstyled?: boolean;
  className?: string;
  disabled?: boolean;
  focusableWhenDisabled?: boolean;
  payload?: unknown;
  shortcut?: string;
  controller?: MenuController<any>;
};

export const DropdownMenuTrigger = defineComponent({
  name: "DropdownMenuTrigger",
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
        : cn("ui-dropdown-menu__trigger", props.className, attrClass as string | undefined);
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

export type DropdownMenuContentProps = {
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

export const DropdownMenuContent = defineComponent({
  name: "DropdownMenuContent",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    side: { type: String as PropType<"top" | "right" | "bottom" | "left">, default: undefined },
    align: { type: String as PropType<"start" | "center" | "end">, default: undefined },
    sideOffset: { type: Number, default: 4 },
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
    const defaults = inject<() => DropdownMenuPortalDefaults>(dropdownMenuPortalKey, () => ({}));
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-dropdown-menu__content", props.className, attrClass as string | undefined);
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

export type DropdownMenuGroupProps = {
  unstyled?: boolean;
  className?: string;
};

export const DropdownMenuGroup = defineComponent({
  name: "DropdownMenuGroup",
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
        : cn("ui-dropdown-menu__group", props.className, attrClass as string | undefined);
      return h(UIMenuGroup, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export type DropdownMenuLabelProps = {
  /** Indents the label to line up with items that carry an icon. */
  inset?: boolean;
  unstyled?: boolean;
  className?: string;
};

export const DropdownMenuLabel = defineComponent({
  name: "DropdownMenuLabel",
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
        : cn("ui-dropdown-menu__label", props.className, attrClass as string | undefined);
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

export type DropdownMenuItemProps = {
  variant?: DropdownMenuVariant;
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

export const DropdownMenuItem = defineComponent({
  name: "DropdownMenuItem",
  inheritAttrs: false,
  props: {
    variant: { type: String as PropType<DropdownMenuVariant>, default: "default" },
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
        ? cn("ui-dropdown-menu__item", props.className, attrClass as string | undefined)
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

export type DropdownMenuCheckboxItemProps = {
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

export const DropdownMenuCheckboxItem = defineComponent({
  name: "DropdownMenuCheckboxItem",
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
            "ui-dropdown-menu__item ui-dropdown-menu__checkbox-item",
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
            h(UIMenuItemIndicator, { class: "ui-dropdown-menu__indicator" }),
            ...(slots.default ? slots.default() : []),
          ],
        },
      );
    };
  },
});

export type DropdownMenuRadioGroupProps = {
  unstyled?: boolean;
  className?: string;
  name?: string;
  value?: string | null;
  modelValue?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string, details: unknown) => unknown;
};

export const DropdownMenuRadioGroup = defineComponent({
  name: "DropdownMenuRadioGroup",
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
        : cn("ui-dropdown-menu__radio-group", props.className, attrClass as string | undefined);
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

export type DropdownMenuRadioItemProps = {
  inset?: boolean;
  unstyled?: boolean;
  className?: string;
  value: string;
  label?: string;
  disabled?: boolean;
  closeOnSelect?: boolean;
};

export const DropdownMenuRadioItem = defineComponent({
  name: "DropdownMenuRadioItem",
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
            "ui-dropdown-menu__item ui-dropdown-menu__radio-item",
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
            h(UIMenuItemIndicator, { class: "ui-dropdown-menu__indicator" }),
            ...(slots.default ? slots.default() : []),
          ],
        },
      );
    };
  },
});

export type DropdownMenuSeparatorProps = {
  unstyled?: boolean;
  className?: string;
};

export const DropdownMenuSeparator = defineComponent({
  name: "DropdownMenuSeparator",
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
        : cn("ui-dropdown-menu__separator", props.className, attrClass as string | undefined);
      return h(UIMenuSeparator, { ...rest, class: classValue || undefined });
    };
  },
});

export type DropdownMenuShortcutProps = {
  unstyled?: boolean;
  className?: string;
};

export const DropdownMenuShortcut = defineComponent({
  name: "DropdownMenuShortcut",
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
        : cn("ui-dropdown-menu__shortcut", props.className, attrClass as string | undefined);
      return h(UIMenuShortcut, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export type DropdownMenuSubProps = {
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

export const DropdownMenuSub = defineComponent({
  name: "DropdownMenuSub",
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

export type DropdownMenuSubTriggerProps = {
  inset?: boolean;
  unstyled?: boolean;
  className?: string;
  disabled?: boolean;
};

export const DropdownMenuSubTrigger = defineComponent({
  name: "DropdownMenuSubTrigger",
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
        : cn("ui-dropdown-menu__sub-trigger", props.className, attrClass as string | undefined);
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

export type DropdownMenuSubContentProps = {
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

export const DropdownMenuSubContent = defineComponent({
  name: "DropdownMenuSubContent",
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
        : cn("ui-dropdown-menu__sub-content", props.className, attrClass as string | undefined);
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
