import { defineComponent, h, inject, provide, type InjectionKey, type PropType } from "vue";
import {
  Drawer as UIDrawer,
  DrawerBackdrop as UIDrawerBackdrop,
  DrawerClose as UIDrawerClose,
  DrawerContent as UIDrawerContent,
  DrawerDescription as UIDrawerDescription,
  DrawerHandle as UIDrawerHandle,
  DrawerTitle as UIDrawerTitle,
  DrawerTrigger as UIDrawerTrigger,
} from "@ui-sdk/vue/drawer";
import type {
  DrawerController,
  DrawerContentProps as UIContentProps,
  DrawerDriver,
  SnapPoint,
  SheetPhysics,
} from "@ui-sdk/vue/drawer";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/drawer/drawer.css";

export type DrawerSide = "top" | "right" | "bottom" | "left";

export interface DrawerProps {
  /** The edge the drawer slides from; the drawer's side is a root option. */
  side?: DrawerSide;
  open?: boolean;
  defaultOpen?: boolean;
  modal?: boolean | "trap-focus";
  closeOnOutsidePress?: boolean;
  dismissible?: boolean;
  controller?: DrawerController<unknown, unknown>;
  persistentElements?: (Element | string)[] | (() => Element[]);
  pendingAnnouncement?: string;
  debug?: boolean;
  container?: Element | DocumentFragment | null;
  snapPoints?: SnapPoint[];
  snapPoint?: SnapPoint | null;
  defaultSnapPoint?: SnapPoint;
  modalAbove?: SnapPoint;
  driver?: DrawerDriver;
  expandOnScroll?: boolean;
  physics?: Partial<SheetPhysics>;
  themeColor?: boolean;
  preventEdgeSwipe?: boolean;
  onOpenChange?: (open: boolean, details: unknown) => unknown;
  onOpenChangeComplete?: (open: boolean) => unknown;
  onDismissAttempt?: (details: unknown) => unknown;
  onSnapPointChange?: (snapPoint: SnapPoint, details: unknown) => unknown;
}

type DrawerPortalDefaults = {
  container?: Element | DocumentFragment | null;
};

const drawerPortalKey: InjectionKey<DrawerPortalDefaults> = Symbol("dz-drawer-portal");

/**
 * shadcn-shaped drawer on the ui-sdk drawer: a sheet that follows the pointer
 * and snaps. Drag, Escape, outside presses and focus return come from `@ui-sdk/vue`.
 */
export const Drawer = defineComponent({
  name: "Drawer",
  inheritAttrs: false,
  props: {
    side: { type: String as PropType<DrawerSide>, default: "bottom" },
    open: { type: Boolean, default: undefined },
    defaultOpen: { type: Boolean, default: undefined },
    modal: { type: [Boolean, String] as PropType<boolean | "trap-focus">, default: undefined },
    closeOnOutsidePress: { type: Boolean, default: undefined },
    dismissible: { type: Boolean, default: undefined },
    controller: {
      type: Object as PropType<DrawerController<unknown, unknown>>,
      default: undefined,
    },
    persistentElements: {
      type: [Array, Function] as PropType<(Element | string)[] | (() => Element[])>,
      default: undefined,
    },
    pendingAnnouncement: { type: String, default: undefined },
    debug: { type: Boolean, default: undefined },
    container: { type: Object as PropType<Element | DocumentFragment | null>, default: undefined },
    snapPoints: { type: Array as PropType<SnapPoint[]>, default: undefined },
    snapPoint: { type: Object as PropType<SnapPoint | null>, default: undefined },
    defaultSnapPoint: { type: Object as PropType<SnapPoint>, default: undefined },
    modalAbove: { type: Object as PropType<SnapPoint>, default: undefined },
    driver: { type: Object as PropType<DrawerDriver>, default: undefined },
    expandOnScroll: { type: Boolean, default: undefined },
    physics: { type: Object as PropType<Partial<SheetPhysics>>, default: undefined },
    themeColor: { type: Boolean, default: undefined },
    preventEdgeSwipe: { type: Boolean, default: undefined },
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
    onSnapPointChange: {
      type: Function as PropType<(snapPoint: SnapPoint, details: unknown) => unknown>,
      default: undefined,
    },
  },
  setup(props, { slots, attrs }) {
    return () => h(UIDrawer, { ...attrs, ...props }, slots);
  },
});

export interface DrawerPortalProps {
  /** Renders the popup into this element instead of in place. */
  container?: Element | DocumentFragment | null;
}

export const DrawerPortal = defineComponent({
  name: "DrawerPortal",
  inheritAttrs: false,
  props: {
    container: { type: Object as PropType<Element | DocumentFragment | null>, default: undefined },
  },
  setup(props, { slots }) {
    provide(drawerPortalKey, { container: props.container });
    return () => slots.default?.() ?? null;
  },
});

export interface DrawerTriggerProps {
  asChild?: boolean;
  unstyled?: boolean;
  className?: string;
  disabled?: boolean;
  focusableWhenDisabled?: boolean;
  payload?: unknown;
  shortcut?: string;
}

export const DrawerTrigger = defineComponent({
  name: "DrawerTrigger",
  inheritAttrs: false,
  props: {
    asChild: { type: Boolean, default: false },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    disabled: { type: Boolean, default: undefined },
    focusableWhenDisabled: { type: Boolean, default: undefined },
    payload: { default: undefined },
    shortcut: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-drawer__trigger", props.className, attrClass as string | undefined);
      return h(
        UIDrawerTrigger,
        {
          ...rest,
          disabled: props.disabled,
          focusableWhenDisabled: props.focusableWhenDisabled,
          payload: props.payload,
          shortcut: props.shortcut,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export interface DrawerCloseProps {
  asChild?: boolean;
  unstyled?: boolean;
  className?: string;
  value?: string;
  action?: (event: Event | undefined, details: unknown) => unknown;
  onAction?: (event: Event | undefined, details: unknown) => unknown;
}

export const DrawerClose = defineComponent({
  name: "DrawerClose",
  inheritAttrs: false,
  props: {
    asChild: { type: Boolean, default: false },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    value: { type: String, default: undefined },
    action: {
      type: Function as PropType<(event: Event | undefined, details: unknown) => unknown>,
      default: undefined,
    },
    onAction: {
      type: Function as PropType<(event: Event | undefined, details: unknown) => unknown>,
      default: undefined,
    },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-drawer__close", props.className, attrClass as string | undefined);
      return h(
        UIDrawerClose,
        {
          ...rest,
          value: props.value,
          action: props.action,
          onAction: props.onAction,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export interface DrawerOverlayProps {
  unstyled?: boolean;
  className?: string;
}

export const DrawerOverlay = defineComponent({
  name: "DrawerOverlay",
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
        : cn("ui-drawer__overlay", props.className, attrClass as string | undefined);
      return h(UIDrawerBackdrop, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export interface DrawerContentProps {
  /** The edge the drawer slides from; rendered as `data-side`. Set it on `Drawer` too. */
  side?: DrawerSide;
  unstyled?: boolean;
  className?: string;
  container?: Element | DocumentFragment | null;
  keepMounted?: boolean;
  initialFocus?: unknown;
  finalFocus?: unknown;
}

export const DrawerContent = defineComponent({
  name: "DrawerContent",
  inheritAttrs: false,
  props: {
    side: { type: String as PropType<DrawerSide>, default: "bottom" },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    container: { type: Object as PropType<Element | DocumentFragment | null>, default: undefined },
    keepMounted: { type: Boolean, default: undefined },
    initialFocus: { type: Object as PropType<unknown>, default: undefined },
    finalFocus: { type: Object as PropType<unknown>, default: undefined },
  },
  setup(props, { slots, attrs }) {
    const defaults = inject(drawerPortalKey, {});
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-drawer__content", props.className, attrClass as string | undefined);
      return [
        h(DrawerOverlay),
        h(
          UIDrawerContent,
          {
            ...rest,
            container: props.container ?? defaults.container,
            keepMounted: props.keepMounted,
            initialFocus: props.initialFocus,
            finalFocus: props.finalFocus,
            "data-side": props.unstyled ? undefined : props.side,
            class: classValue || undefined,
          },
          slots,
        ),
      ];
    };
  },
});

export interface DrawerHandleProps {
  unstyled?: boolean;
  className?: string;
}

/**
 * The grabber. Pressing it moves to the next snap point; arrow keys, Home and
 * End step. Give it an accessible name, like `aria-label="Resize"`.
 */
export const DrawerHandle = defineComponent({
  name: "DrawerHandle",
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
        : cn("ui-drawer__handle", props.className, attrClass as string | undefined);
      return h(UIDrawerHandle, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export interface DrawerHeaderProps {
  unstyled?: boolean;
  className?: string;
}

export const DrawerHeader = defineComponent({
  name: "DrawerHeader",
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
        : cn("ui-drawer__header", props.className, attrClass as string | undefined);
      return h("div", { ...rest, class: classValue || undefined }, slots.default?.());
    };
  },
});

export interface DrawerFooterProps {
  unstyled?: boolean;
  className?: string;
}

export const DrawerFooter = defineComponent({
  name: "DrawerFooter",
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
        : cn("ui-drawer__footer", props.className, attrClass as string | undefined);
      return h("div", { ...rest, class: classValue || undefined }, slots.default?.());
    };
  },
});

export interface DrawerTitleProps {
  unstyled?: boolean;
  className?: string;
}

export const DrawerTitle = defineComponent({
  name: "DrawerTitle",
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
        : cn("ui-drawer__title", props.className, attrClass as string | undefined);
      return h(UIDrawerTitle, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export interface DrawerDescriptionProps {
  unstyled?: boolean;
  className?: string;
}

export const DrawerDescription = defineComponent({
  name: "DrawerDescription",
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
        : cn("ui-drawer__description", props.className, attrClass as string | undefined);
      return h(UIDrawerDescription, { ...rest, class: classValue || undefined }, slots);
    };
  },
});
