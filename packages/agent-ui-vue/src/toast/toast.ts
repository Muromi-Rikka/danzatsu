import { defineComponent, h, type PropType } from "vue";
import {
  Toast as UIToast,
  ToastAction as UIToastAction,
  ToastClose as UIToastClose,
  ToastDescription as UIToastDescription,
  ToastRegion,
  ToastTitle as UIToastTitle,
  toast as sharedToast,
  type ToastType,
} from "@ui-sdk/vue/toast";
import type { ToastRegionOptions } from "@ui-sdk/vue/toast";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/toast/toast.css";

export interface ToasterProps {
  /** Edge the region sits on. */
  side?: "top" | "bottom";
  /** Where along that edge the region sits. */
  align?: "start" | "center" | "end";
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
  maxVisible?: number;
  expanded?: boolean;
  shortcut?: ToastRegionOptions["shortcut"];
  pendingAnnouncement?: string;
  debug?: boolean;
}

export interface ToastProps {
  /** Notification type; rendered as `data-type`. */
  type?: ToastType;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export interface ToastTitleProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export interface ToastDescriptionProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export interface ToastActionProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
  dismiss?: boolean;
  onAction?: (details?: unknown) => unknown;
}

export interface ToastCloseProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
  onAction?: (details?: unknown) => unknown;
}

export interface UseToastReturn {
  /** Shows a toast from anywhere: `toast("Saved")`, `toast.success(...)`. */
  toast: typeof sharedToast;
  /** Closes one toast by id, or every toast without one. */
  dismiss: (id?: string) => void;
}

function CloseIcon() {
  return h(
    "svg",
    {
      viewBox: "0 0 16 16",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.5",
      "aria-hidden": "true",
    },
    h("path", { d: "M4 4l8 8M12 4L4 12" }),
  );
}

/**
 * shadcn-shaped toast region on the ui-sdk toast behavior: stacking, timers,
 * swipe dismissal, Escape and screen-reader announcements come from
 * `@ui-sdk/vue`.
 */
export const Toaster = defineComponent({
  name: "Toaster",
  inheritAttrs: false,
  props: {
    side: { type: String as PropType<"top" | "bottom">, default: undefined },
    align: { type: String as PropType<"start" | "center" | "end">, default: undefined },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    maxVisible: { type: Number, default: undefined },
    expanded: { type: Boolean, default: undefined },
    shortcut: { type: String as PropType<ToastRegionOptions["shortcut"]>, default: undefined },
    pendingAnnouncement: { type: String, default: undefined },
    debug: { type: Boolean, default: undefined },
  },
  setup(props, { attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-toast-region", props.className, attrClass as string | undefined);
      return h(
        ToastRegion,
        {
          ...rest,
          toaster: sharedToast,
          side: props.side,
          align: props.align,
          maxVisible: props.maxVisible,
          expanded: props.expanded,
          shortcut: props.shortcut,
          pendingAnnouncement: props.pendingAnnouncement,
          debug: props.debug,
          class: classValue || undefined,
        },
        {
          default: () =>
            h(
              Toast,
              { unstyled: props.unstyled },
              {
                default: () => [
                  h("div", { class: "ui-toast__content" }, [
                    h(ToastTitle, { unstyled: props.unstyled }),
                    h(ToastDescription, { unstyled: props.unstyled }),
                  ]),
                  h(ToastAction, { unstyled: props.unstyled }),
                  h(
                    ToastClose,
                    { unstyled: props.unstyled, "aria-label": "Close" },
                    { default: () => h(CloseIcon) },
                  ),
                ],
              },
            ),
        },
      );
    };
  },
});

export const Toast = defineComponent({
  name: "Toast",
  inheritAttrs: false,
  props: {
    type: { type: String as PropType<ToastType>, default: undefined },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-toast", props.className, attrClass as string | undefined);
      return h(
        UIToast,
        {
          ...rest,
          "data-type": props.type,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export const ToastTitle = defineComponent({
  name: "ToastTitle",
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
        : cn("ui-toast__title", props.className, attrClass as string | undefined);
      return h(UIToastTitle, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export const ToastDescription = defineComponent({
  name: "ToastDescription",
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
        : cn("ui-toast__description", props.className, attrClass as string | undefined);
      return h(UIToastDescription, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export const ToastAction = defineComponent({
  name: "ToastAction",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    dismiss: { type: Boolean, default: undefined },
    onAction: { type: Function as PropType<(details?: unknown) => unknown>, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-toast__action", props.className, attrClass as string | undefined);
      return h(
        UIToastAction,
        {
          ...rest,
          dismiss: props.dismiss,
          onAction: props.onAction,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export const ToastClose = defineComponent({
  name: "ToastClose",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    onAction: { type: Function as PropType<(details?: unknown) => unknown>, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-toast__close", props.className, attrClass as string | undefined);
      return h(
        UIToastClose,
        { ...rest, onAction: props.onAction, class: classValue || undefined },
        slots.default ? slots : { default: () => h(CloseIcon) },
      );
    };
  },
});

/** The shared toaster and a dismiss helper, in the shape shadcn's `useToast` returns. */
export function useToast(): UseToastReturn {
  return { toast: sharedToast, dismiss: (id) => sharedToast.dismiss(id) };
}
