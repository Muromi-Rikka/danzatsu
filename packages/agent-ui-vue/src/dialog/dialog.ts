import { defineComponent, h, inject, provide, type InjectionKey, type PropType } from "vue";
import {
  Dialog as UIDialog,
  DialogBackdrop as UIDialogBackdrop,
  DialogClose as UIDialogClose,
  DialogContent as UIDialogContent,
  DialogDescription as UIDialogDescription,
  DialogTitle as UIDialogTitle,
  DialogTrigger as UIDialogTrigger,
} from "@ui-sdk/vue/dialog";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/dialog/dialog.css";

import type { DialogContentProps as UIContentProps } from "@ui-sdk/vue/dialog";

export interface DialogProps {
  /** Whether the dialog starts open. */
  defaultOpen?: boolean;
  /** Controlled open state. */
  open?: boolean;
  modal?: boolean | "trap-focus";
  closeOnOutsidePress?: boolean;
  dismissible?: boolean;
  container?: Element | DocumentFragment | null;
  pendingAnnouncement?: string;
  debug?: boolean;
  onOpenChange?: (open: boolean, details: unknown) => unknown;
}

type DialogPortalDefaults = {
  container?: Element | DocumentFragment | null;
  inline?: boolean;
};

const dialogPortalKey: InjectionKey<DialogPortalDefaults> = Symbol("dz-dialog-portal");

export interface DialogPortalProps {
  /** Renders the popup into this element instead of in place. */
  container?: Element | DocumentFragment | null;
  /** Keeps the dialog and its overlay where they are in the page. */
  inline?: boolean;
}

/**
 * shadcn-shaped dialog on the ui-sdk dialog behavior: focus trapping,
 * Escape, outside presses and focus return come from `@ui-sdk/vue`.
 */
export const Dialog = defineComponent({
  name: "Dialog",
  inheritAttrs: false,
  props: {
    defaultOpen: { type: Boolean, default: undefined },
    open: { type: Boolean, default: undefined },
    modal: { type: [Boolean, String] as PropType<boolean | "trap-focus">, default: undefined },
    closeOnOutsidePress: { type: Boolean, default: undefined },
    dismissible: { type: Boolean, default: undefined },
    container: { type: Object as PropType<Element | DocumentFragment | null>, default: undefined },
    pendingAnnouncement: { type: String, default: undefined },
    debug: { type: Boolean, default: undefined },
    onOpenChange: {
      type: Function as PropType<(open: boolean, details: unknown) => unknown>,
      default: undefined,
    },
  },
  setup(props, { slots, attrs }) {
    return () =>
      h(
        UIDialog,
        {
          ...attrs,
          defaultOpen: props.defaultOpen,
          open: props.open,
          modal: props.modal,
          closeOnOutsidePress: props.closeOnOutsidePress,
          dismissible: props.dismissible,
          container: props.container,
          pendingAnnouncement: props.pendingAnnouncement,
          debug: props.debug,
          onOpenChange: props.onOpenChange,
        },
        slots,
      );
  },
});

/**
 * Supplies `container` and `inline` defaults to the dialog parts below it.
 * It renders no element of its own, so it can wrap the trigger and content.
 */
export const DialogPortal = defineComponent({
  name: "DialogPortal",
  inheritAttrs: false,
  props: {
    container: { type: Object as PropType<Element | DocumentFragment | null>, default: undefined },
    inline: { type: Boolean, default: undefined },
  },
  setup(props, { slots }) {
    provide(dialogPortalKey, { container: props.container, inline: props.inline });
    return () => slots.default?.() ?? null;
  },
});

export interface DialogTriggerProps {
  asChild?: boolean;
  unstyled?: boolean;
  className?: string;
  disabled?: boolean;
  value?: string;
}

export const DialogTrigger = defineComponent({
  name: "DialogTrigger",
  inheritAttrs: false,
  props: {
    asChild: { type: Boolean, default: false },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    disabled: { type: Boolean, default: undefined },
    value: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-dialog__trigger", props.className, attrClass as string | undefined);
      return h(
        UIDialogTrigger,
        {
          ...rest,
          disabled: props.disabled,
          value: props.value,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export interface DialogOverlayProps {
  unstyled?: boolean;
  className?: string;
}

export const DialogOverlay = defineComponent({
  name: "DialogOverlay",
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
        : cn("ui-dialog__overlay", props.className, attrClass as string | undefined);
      return h(UIDialogBackdrop, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export interface DialogContentProps {
  unstyled?: boolean;
  className?: string;
  inline?: boolean;
  container?: Element | DocumentFragment | null;
  keepMounted?: boolean;
  initialFocus?: unknown;
  finalFocus?: unknown;
}

export const DialogContent = defineComponent({
  name: "DialogContent",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    inline: { type: Boolean, default: undefined },
    container: { type: Object as PropType<Element | DocumentFragment | null>, default: undefined },
    keepMounted: { type: Boolean, default: undefined },
    initialFocus: { type: Object as PropType<unknown>, default: undefined },
    finalFocus: { type: Object as PropType<unknown>, default: undefined },
  },
  setup(props, { slots, attrs }) {
    const defaults = inject(dialogPortalKey, {});
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-dialog__content", props.className, attrClass as string | undefined);
      return [
        h(DialogOverlay),
        h(
          UIDialogContent,
          {
            ...rest,
            inline: props.inline ?? defaults.inline ?? false,
            container: props.container ?? defaults.container,
            keepMounted: props.keepMounted,
            initialFocus: props.initialFocus,
            finalFocus: props.finalFocus,
            class: classValue || undefined,
          },
          slots,
        ),
      ];
    };
  },
});

export interface DialogHeaderProps {
  unstyled?: boolean;
  className?: string;
}

export const DialogHeader = defineComponent({
  name: "DialogHeader",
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
        : cn("ui-dialog__header", props.className, attrClass as string | undefined);
      return h("div", { ...rest, class: classValue || undefined }, slots.default?.());
    };
  },
});

export interface DialogFooterProps {
  unstyled?: boolean;
  className?: string;
}

export const DialogFooter = defineComponent({
  name: "DialogFooter",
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
        : cn("ui-dialog__footer", props.className, attrClass as string | undefined);
      return h("div", { ...rest, class: classValue || undefined }, slots.default?.());
    };
  },
});

export interface DialogTitleProps {
  unstyled?: boolean;
  className?: string;
}

export const DialogTitle = defineComponent({
  name: "DialogTitle",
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
        : cn("ui-dialog__title", props.className, attrClass as string | undefined);
      return h(UIDialogTitle, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export interface DialogDescriptionProps {
  unstyled?: boolean;
  className?: string;
}

export const DialogDescription = defineComponent({
  name: "DialogDescription",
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
        : cn("ui-dialog__description", props.className, attrClass as string | undefined);
      return h(UIDialogDescription, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export interface DialogCloseProps {
  asChild?: boolean;
  unstyled?: boolean;
  className?: string;
  value?: string;
  action?: (event: Event | undefined, details: unknown) => unknown;
  onAction?: (event: Event | undefined, details: unknown) => unknown;
}

export const DialogClose = defineComponent({
  name: "DialogClose",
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
        : cn("ui-dialog__close", props.className, attrClass as string | undefined);
      return h(
        UIDialogClose,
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
