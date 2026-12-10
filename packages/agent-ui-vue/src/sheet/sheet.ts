import { defineComponent, h, type PropType } from "vue";
import {
  Drawer as UIDrawer,
  DrawerBackdrop as UIDrawerBackdrop,
  DrawerClose as UIDrawerClose,
  DrawerContent as UIDrawerContent,
  DrawerDescription as UIDrawerDescription,
  DrawerTitle as UIDrawerTitle,
  DrawerTrigger as UIDrawerTrigger,
} from "@ui-sdk/vue/drawer";
import type { DrawerController, DrawerDriver, SnapPoint, SheetPhysics } from "@ui-sdk/vue/drawer";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/sheet/sheet.css";

export type SheetSide = "top" | "right" | "bottom" | "left";

export interface SheetProps {
  /** The edge the sheet slides from; the drawer's side is a root option. */
  side?: SheetSide;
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

/**
 * shadcn-shaped sheet on the ui-sdk drawer: a dialog that slides in from an edge.
 * Focus trapping, Escape, outside presses and dragging come from `@ui-sdk/vue`.
 */
export const Sheet = defineComponent({
  name: "Sheet",
  inheritAttrs: false,
  props: {
    side: { type: String as PropType<SheetSide>, default: "right" },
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

export interface SheetTriggerProps {
  asChild?: boolean;
  unstyled?: boolean;
  className?: string;
  disabled?: boolean;
  focusableWhenDisabled?: boolean;
  payload?: unknown;
  shortcut?: string;
}

export const SheetTrigger = defineComponent({
  name: "SheetTrigger",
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
        : cn("ui-sheet__trigger", props.className, attrClass as string | undefined);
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

export interface SheetCloseProps {
  asChild?: boolean;
  unstyled?: boolean;
  className?: string;
  value?: string;
  action?: (event: Event | undefined, details: unknown) => unknown;
  onAction?: (event: Event | undefined, details: unknown) => unknown;
}

export const SheetClose = defineComponent({
  name: "SheetClose",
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
        : cn("ui-sheet__close", props.className, attrClass as string | undefined);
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

export interface SheetOverlayProps {
  unstyled?: boolean;
  className?: string;
}

export const SheetOverlay = defineComponent({
  name: "SheetOverlay",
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
        : cn("ui-sheet__overlay", props.className, attrClass as string | undefined);
      return h(UIDrawerBackdrop, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export interface SheetContentProps {
  /** The edge the sheet slides from; rendered as `data-side`. Set it on `Sheet` too. */
  side?: SheetSide;
  unstyled?: boolean;
  className?: string;
  keepMounted?: boolean;
  initialFocus?: unknown;
  finalFocus?: unknown;
}

export const SheetContent = defineComponent({
  name: "SheetContent",
  inheritAttrs: false,
  props: {
    side: { type: String as PropType<SheetSide>, default: "right" },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    keepMounted: { type: Boolean, default: undefined },
    initialFocus: { type: Object as PropType<unknown>, default: undefined },
    finalFocus: { type: Object as PropType<unknown>, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-sheet__content", props.className, attrClass as string | undefined);
      return [
        h(SheetOverlay),
        h(
          UIDrawerContent,
          {
            ...rest,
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

export interface SheetHeaderProps {
  unstyled?: boolean;
  className?: string;
}

export const SheetHeader = defineComponent({
  name: "SheetHeader",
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
        : cn("ui-sheet__header", props.className, attrClass as string | undefined);
      return h("div", { ...rest, class: classValue || undefined }, slots.default?.());
    };
  },
});

export interface SheetFooterProps {
  unstyled?: boolean;
  className?: string;
}

export const SheetFooter = defineComponent({
  name: "SheetFooter",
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
        : cn("ui-sheet__footer", props.className, attrClass as string | undefined);
      return h("div", { ...rest, class: classValue || undefined }, slots.default?.());
    };
  },
});

export interface SheetTitleProps {
  unstyled?: boolean;
  className?: string;
}

export const SheetTitle = defineComponent({
  name: "SheetTitle",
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
        : cn("ui-sheet__title", props.className, attrClass as string | undefined);
      return h(UIDrawerTitle, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export interface SheetDescriptionProps {
  unstyled?: boolean;
  className?: string;
}

export const SheetDescription = defineComponent({
  name: "SheetDescription",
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
        : cn("ui-sheet__description", props.className, attrClass as string | undefined);
      return h(UIDrawerDescription, { ...rest, class: classValue || undefined }, slots);
    };
  },
});
