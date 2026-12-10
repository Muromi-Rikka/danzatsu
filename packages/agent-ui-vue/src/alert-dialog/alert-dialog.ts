import { defineComponent, h, inject, provide, type InjectionKey, type PropType } from "vue";
import {
  AlertDialog as UIAlertDialog,
  AlertDialogBackdrop as UIAlertDialogBackdrop,
  AlertDialogClose as UIAlertDialogClose,
  AlertDialogContent as UIAlertDialogContent,
  AlertDialogDescription as UIAlertDialogDescription,
  AlertDialogTitle as UIAlertDialogTitle,
  AlertDialogTrigger as UIAlertDialogTrigger,
} from "@ui-sdk/vue/alert-dialog";
import type { AlertDialogContentProps as UIContentProps } from "@ui-sdk/vue/alert-dialog";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/alert-dialog/alert-dialog.css";

export type AlertDialogSize = "default" | "sm";
export type AlertDialogActionVariant = "default" | "destructive" | "outline";

export interface AlertDialogProps {
  open?: boolean;
  defaultOpen?: boolean;
  dismissible?: boolean;
  persistentElements?: (Element | string)[] | (() => Element[]);
  pendingAnnouncement?: string;
  debug?: boolean;
  container?: Element | DocumentFragment | null;
  onOpenChange?: (open: boolean, details: unknown) => unknown;
  onOpenChangeComplete?: (open: boolean) => unknown;
  onDismissAttempt?: (details: unknown) => unknown;
}

type AlertDialogPortalDefaults = {
  container?: Element | DocumentFragment | null;
  inline?: boolean;
};

const alertDialogPortalKey: InjectionKey<AlertDialogPortalDefaults> =
  Symbol("dz-alert-dialog-portal");

/**
 * shadcn-shaped alert dialog on the ui-sdk dialog behavior: it waits for an
 * explicit answer, and Escape or an outside press does not dismiss it.
 */
export const AlertDialog = defineComponent({
  name: "AlertDialog",
  inheritAttrs: false,
  props: {
    open: { type: Boolean, default: undefined },
    defaultOpen: { type: Boolean, default: undefined },
    dismissible: { type: Boolean, default: undefined },
    persistentElements: {
      type: [Array, Function] as PropType<(Element | string)[] | (() => Element[])>,
      default: undefined,
    },
    pendingAnnouncement: { type: String, default: undefined },
    debug: { type: Boolean, default: undefined },
    container: { type: Object as PropType<Element | DocumentFragment | null>, default: undefined },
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
  },
  setup(props, { slots, attrs }) {
    return () => h(UIAlertDialog, { ...attrs, ...props }, slots);
  },
});

export interface AlertDialogPortalProps {
  /** Renders the popup into this element instead of in place. */
  container?: Element | DocumentFragment | null;
  /** Keeps the dialog and its overlay where they are in the page. */
  inline?: boolean;
}

export const AlertDialogPortal = defineComponent({
  name: "AlertDialogPortal",
  inheritAttrs: false,
  props: {
    container: { type: Object as PropType<Element | DocumentFragment | null>, default: undefined },
    inline: { type: Boolean, default: undefined },
  },
  setup(props, { slots }) {
    provide(alertDialogPortalKey, { container: props.container, inline: props.inline });
    return () => slots.default?.() ?? null;
  },
});

export interface AlertDialogTriggerProps {
  asChild?: boolean;
  unstyled?: boolean;
  className?: string;
  disabled?: boolean;
  focusableWhenDisabled?: boolean;
  payload?: unknown;
  shortcut?: string;
}

export const AlertDialogTrigger = defineComponent({
  name: "AlertDialogTrigger",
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
        : cn("ui-alert-dialog__trigger", props.className, attrClass as string | undefined);
      return h(
        UIAlertDialogTrigger,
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

export interface AlertDialogOverlayProps {
  unstyled?: boolean;
  className?: string;
}

export const AlertDialogOverlay = defineComponent({
  name: "AlertDialogOverlay",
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
        : cn("ui-alert-dialog__overlay", props.className, attrClass as string | undefined);
      return h(UIAlertDialogBackdrop, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export interface AlertDialogContentProps {
  /** Panel width; rendered as `data-size` for the stylesheet. */
  size?: AlertDialogSize;
  unstyled?: boolean;
  className?: string;
  inline?: boolean;
  container?: Element | DocumentFragment | null;
  keepMounted?: boolean;
  initialFocus?: unknown;
  finalFocus?: unknown;
}

export const AlertDialogContent = defineComponent({
  name: "AlertDialogContent",
  inheritAttrs: false,
  props: {
    size: { type: String as PropType<AlertDialogSize>, default: "default" },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    inline: { type: Boolean, default: undefined },
    container: { type: Object as PropType<Element | DocumentFragment | null>, default: undefined },
    keepMounted: { type: Boolean, default: undefined },
    initialFocus: { type: Object as PropType<unknown>, default: undefined },
    finalFocus: { type: Object as PropType<unknown>, default: undefined },
  },
  setup(props, { slots, attrs }) {
    const defaults = inject(alertDialogPortalKey, {});
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-alert-dialog__content", props.className, attrClass as string | undefined);
      return [
        h(AlertDialogOverlay),
        h(
          UIAlertDialogContent,
          {
            ...rest,
            inline: props.inline ?? defaults.inline ?? false,
            container: props.container ?? defaults.container,
            keepMounted: props.keepMounted,
            initialFocus: props.initialFocus,
            finalFocus: props.finalFocus,
            "data-size": props.unstyled ? undefined : props.size,
            class: classValue || undefined,
          },
          slots,
        ),
      ];
    };
  },
});

export interface AlertDialogHeaderProps {
  unstyled?: boolean;
  className?: string;
}

export const AlertDialogHeader = defineComponent({
  name: "AlertDialogHeader",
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
        : cn("ui-alert-dialog__header", props.className, attrClass as string | undefined);
      return h("div", { ...rest, class: classValue || undefined }, slots.default?.());
    };
  },
});

export interface AlertDialogFooterProps {
  unstyled?: boolean;
  className?: string;
}

export const AlertDialogFooter = defineComponent({
  name: "AlertDialogFooter",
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
        : cn("ui-alert-dialog__footer", props.className, attrClass as string | undefined);
      return h("div", { ...rest, class: classValue || undefined }, slots.default?.());
    };
  },
});

export interface AlertDialogTitleProps {
  unstyled?: boolean;
  className?: string;
}

export const AlertDialogTitle = defineComponent({
  name: "AlertDialogTitle",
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
        : cn("ui-alert-dialog__title", props.className, attrClass as string | undefined);
      return h(UIAlertDialogTitle, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export interface AlertDialogDescriptionProps {
  unstyled?: boolean;
  className?: string;
}

export const AlertDialogDescription = defineComponent({
  name: "AlertDialogDescription",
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
        : cn("ui-alert-dialog__description", props.className, attrClass as string | undefined);
      return h(UIAlertDialogDescription, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export interface AlertDialogActionProps {
  /** Visual treatment; rendered as `data-variant` for the stylesheet. */
  variant?: AlertDialogActionVariant;
  /** Control height and padding; rendered as `data-size`. */
  size?: "default" | "sm";
  unstyled?: boolean;
  className?: string;
  value?: string;
  action?: (event: Event | undefined, details: unknown) => unknown;
  onAction?: (event: Event | undefined, details: unknown) => unknown;
}

export const AlertDialogAction = defineComponent({
  name: "AlertDialogAction",
  inheritAttrs: false,
  props: {
    variant: { type: String as PropType<AlertDialogActionVariant>, default: "default" },
    size: { type: String as PropType<"default" | "sm">, default: "default" },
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
        : cn("ui-alert-dialog__action", props.className, attrClass as string | undefined);
      return h(
        UIAlertDialogClose,
        {
          ...rest,
          value: props.value,
          action: props.action,
          onAction: props.onAction,
          "data-variant": props.unstyled ? undefined : props.variant,
          "data-size": props.unstyled ? undefined : props.size,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export interface AlertDialogCancelProps {
  variant?: AlertDialogActionVariant;
  size?: "default" | "sm";
  unstyled?: boolean;
  className?: string;
  value?: string;
  action?: (event: Event | undefined, details: unknown) => unknown;
  onAction?: (event: Event | undefined, details: unknown) => unknown;
}

export const AlertDialogCancel = defineComponent({
  name: "AlertDialogCancel",
  inheritAttrs: false,
  props: {
    variant: { type: String as PropType<AlertDialogActionVariant>, default: "outline" },
    size: { type: String as PropType<"default" | "sm">, default: "default" },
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
        : cn("ui-alert-dialog__action", props.className, attrClass as string | undefined);
      return h(
        UIAlertDialogClose,
        {
          ...rest,
          value: props.value,
          action: props.action,
          onAction: props.onAction,
          "data-variant": props.unstyled ? undefined : props.variant,
          "data-size": props.unstyled ? undefined : props.size,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});
