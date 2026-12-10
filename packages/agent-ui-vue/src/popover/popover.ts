import { defineComponent, h, type PropType } from "vue";
import {
  Popover as UIPopover,
  PopoverContent as UIPopoverContent,
  PopoverDescription as UIPopoverDescription,
  PopoverTitle as UIPopoverTitle,
  PopoverTrigger as UIPopoverTrigger,
} from "@ui-sdk/vue/popover";
import type { PopoverController } from "@ui-sdk/vue/popover";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/popover/popover.css";

export interface PopoverProps {
  open?: boolean;
  defaultOpen?: boolean;
  modal?: boolean | "trap-focus";
  openOnHover?: boolean;
  delay?: number;
  closeDelay?: number;
  presentation?: "auto" | "popover" | "sheet";
  controller?: PopoverController<unknown>;
  dismissible?: boolean;
  debug?: boolean;
  container?: Element | DocumentFragment | null;
  onOpenChange?: (open: boolean, details: unknown) => unknown;
  onOpenChangeComplete?: (open: boolean) => unknown;
  onDismissAttempt?: (details: unknown) => unknown;
}

/**
 * shadcn-shaped popover on the ui-sdk popover behavior: positioning, Escape,
 * outside presses and focus return come from `@ui-sdk/vue`.
 */
export const Popover = defineComponent({
  name: "Popover",
  inheritAttrs: false,
  props: {
    open: { type: Boolean, default: undefined },
    defaultOpen: { type: Boolean, default: undefined },
    modal: { type: [Boolean, String] as PropType<boolean | "trap-focus">, default: undefined },
    openOnHover: { type: Boolean, default: undefined },
    delay: { type: Number, default: undefined },
    closeDelay: { type: Number, default: undefined },
    presentation: { type: String as PropType<"auto" | "popover" | "sheet">, default: undefined },
    controller: { type: Object as PropType<PopoverController<unknown>>, default: undefined },
    dismissible: { type: Boolean, default: undefined },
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
    return () => h(UIPopover, { ...attrs, ...props }, slots);
  },
});

export interface PopoverTriggerProps {
  asChild?: boolean;
  unstyled?: boolean;
  className?: string;
  disabled?: boolean;
  focusableWhenDisabled?: boolean;
  payload?: unknown;
  shortcut?: string;
}

export const PopoverTrigger = defineComponent({
  name: "PopoverTrigger",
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
        : cn("ui-popover__trigger", props.className, attrClass as string | undefined);
      return h(
        UIPopoverTrigger,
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

export interface PopoverContentProps {
  unstyled?: boolean;
  className?: string;
  side?: "top" | "bottom" | "left" | "right" | "start" | "end";
  align?: "start" | "center" | "end";
  sideOffset?: number;
  alignOffset?: number;
  collisionPadding?: number;
  arrowPadding?: number;
  anchor?: unknown;
  initialFocus?: unknown;
  finalFocus?: unknown;
  keepMounted?: boolean;
  inline?: boolean;
  container?: Element | DocumentFragment | null;
}

export const PopoverContent = defineComponent({
  name: "PopoverContent",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    side: {
      type: String as PropType<"top" | "bottom" | "left" | "right" | "start" | "end">,
      default: undefined,
    },
    align: { type: String as PropType<"start" | "center" | "end">, default: undefined },
    sideOffset: { type: Number, default: undefined },
    alignOffset: { type: Number, default: undefined },
    collisionPadding: { type: Number, default: undefined },
    arrowPadding: { type: Number, default: undefined },
    anchor: { default: undefined },
    initialFocus: { type: Object as PropType<unknown>, default: undefined },
    finalFocus: { type: Object as PropType<unknown>, default: undefined },
    keepMounted: { type: Boolean, default: undefined },
    inline: { type: Boolean, default: true },
    container: { type: Object as PropType<Element | DocumentFragment | null>, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-popover__content", props.className, attrClass as string | undefined);
      return h(
        UIPopoverContent,
        {
          ...rest,
          side: props.side,
          align: props.align,
          sideOffset: props.sideOffset,
          alignOffset: props.alignOffset,
          collisionPadding: props.collisionPadding,
          arrowPadding: props.arrowPadding,
          anchor: props.anchor,
          initialFocus: props.initialFocus,
          finalFocus: props.finalFocus,
          keepMounted: props.keepMounted,
          inline: props.inline,
          container: props.container,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export interface PopoverAnchorProps {
  unstyled?: boolean;
  className?: string;
}

/**
 * A presentational anchor. Pass its element through `PopoverContent`'s
 * `anchor` prop to position the panel against it instead of the trigger.
 */
export const PopoverAnchor = defineComponent({
  name: "PopoverAnchor",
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
        : cn("ui-popover__anchor", props.className, attrClass as string | undefined);
      return h("div", { ...rest, class: classValue || undefined }, slots.default?.());
    };
  },
});

export interface PopoverHeaderProps {
  unstyled?: boolean;
  className?: string;
}

export const PopoverHeader = defineComponent({
  name: "PopoverHeader",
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
        : cn("ui-popover__header", props.className, attrClass as string | undefined);
      return h("div", { ...rest, class: classValue || undefined }, slots.default?.());
    };
  },
});

export interface PopoverTitleProps {
  unstyled?: boolean;
  className?: string;
}

export const PopoverTitle = defineComponent({
  name: "PopoverTitle",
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
        : cn("ui-popover__title", props.className, attrClass as string | undefined);
      return h(UIPopoverTitle, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export interface PopoverDescriptionProps {
  unstyled?: boolean;
  className?: string;
}

export const PopoverDescription = defineComponent({
  name: "PopoverDescription",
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
        : cn("ui-popover__description", props.className, attrClass as string | undefined);
      return h(UIPopoverDescription, { ...rest, class: classValue || undefined }, slots);
    };
  },
});
