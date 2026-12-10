import { defineComponent, h, inject, provide, type InjectionKey, type PropType } from "vue";
import {
  Tooltip as UITooltip,
  TooltipArrow as UITooltipArrow,
  TooltipContent as UITooltipContent,
  TooltipTrigger as UITooltipTrigger,
} from "@ui-sdk/vue/tooltip";
import type { TooltipController, TooltipPayloadChangeReason } from "@ui-sdk/vue/tooltip";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/tooltip/tooltip.css";

const tooltipProviderKey: InjectionKey<number | undefined> = Symbol("dz-tooltip-provider");

export interface TooltipProviderProps {
  /** Milliseconds the pointer rests before a tooltip opens; defaults to 0. */
  delayDuration?: number;
}

/**
 * Supplies the open delay shared by the tooltips below it. It renders no
 * element, so the tooltip behavior stays in `@ui-sdk/vue`.
 */
export const TooltipProvider = defineComponent({
  name: "TooltipProvider",
  inheritAttrs: false,
  props: {
    delayDuration: { type: Number, default: 0 },
  },
  setup(props, { slots }) {
    provide(tooltipProviderKey, props.delayDuration);
    return () => slots.default?.() ?? null;
  },
});

export interface TooltipProps {
  delay?: number;
  open?: boolean;
  defaultOpen?: boolean;
  closeDelay?: number;
  disabled?: boolean;
  toggleable?: boolean;
  closeOnPress?: boolean;
  type?: "label" | "description";
  shortcut?: string;
  controller?: TooltipController<unknown>;
  debug?: boolean;
  container?: Element | DocumentFragment | null;
  onOpenChange?: (open: boolean, details: unknown) => unknown;
  onOpenChangeComplete?: (open: boolean) => unknown;
  onPayloadChange?: (payload: unknown, details: unknown) => unknown;
}

export const Tooltip = defineComponent({
  name: "Tooltip",
  inheritAttrs: false,
  props: {
    delay: { type: Number, default: undefined },
    open: { type: Boolean, default: undefined },
    defaultOpen: { type: Boolean, default: undefined },
    closeDelay: { type: Number, default: undefined },
    disabled: { type: Boolean, default: undefined },
    toggleable: { type: Boolean, default: undefined },
    closeOnPress: { type: Boolean, default: undefined },
    type: { type: String as PropType<"label" | "description">, default: undefined },
    shortcut: { type: String, default: undefined },
    controller: { type: Object as PropType<TooltipController<unknown>>, default: undefined },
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
    onPayloadChange: {
      type: Function as PropType<
        (payload: unknown, details: TooltipPayloadChangeReason) => unknown
      >,
      default: undefined,
    },
  },
  setup(props, { slots, attrs }) {
    const inherited = inject(tooltipProviderKey, undefined);
    return () => {
      const partProps: Record<string, unknown> = {
        ...attrs,
        open: props.open,
        defaultOpen: props.defaultOpen,
        delay: props.delay ?? inherited,
        closeDelay: props.closeDelay,
        disabled: props.disabled,
        toggleable: props.toggleable,
        closeOnPress: props.closeOnPress,
        type: props.type,
        shortcut: props.shortcut,
        controller: props.controller,
        debug: props.debug,
        container: props.container,
        onOpenChange: props.onOpenChange,
        onOpenChangeComplete: props.onOpenChangeComplete,
        onPayloadChange: props.onPayloadChange,
      };
      return h(UITooltip, partProps, slots);
    };
  },
});

export interface TooltipTriggerProps {
  asChild?: boolean;
  unstyled?: boolean;
  className?: string;
  payload?: unknown;
}

export const TooltipTrigger = defineComponent({
  name: "TooltipTrigger",
  inheritAttrs: false,
  props: {
    asChild: { type: Boolean, default: false },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    payload: { default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-tooltip__trigger", props.className, attrClass as string | undefined);
      return h(
        UITooltipTrigger,
        {
          ...rest,
          payload: props.payload,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export interface TooltipContentProps {
  unstyled?: boolean;
  className?: string;
  side?: "top" | "bottom" | "left" | "right" | "start" | "end";
  align?: "start" | "center" | "end";
  sideOffset?: number;
  alignOffset?: number;
  collisionPadding?: number;
  arrowPadding?: number;
  anchor?: unknown;
  container?: Element | DocumentFragment | null;
}

export const TooltipContent = defineComponent({
  name: "TooltipContent",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    side: {
      type: String as PropType<"top" | "bottom" | "left" | "right" | "start" | "end">,
      default: undefined,
    },
    align: { type: String as PropType<"start" | "center" | "end">, default: undefined },
    sideOffset: { type: Number, default: 0 },
    alignOffset: { type: Number, default: undefined },
    collisionPadding: { type: Number, default: undefined },
    arrowPadding: { type: Number, default: undefined },
    anchor: { default: undefined },
    container: { type: Object as PropType<Element | DocumentFragment | null>, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-tooltip__content", props.className, attrClass as string | undefined);
      return h(
        UITooltipContent,
        {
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
        },
        {
          default: (scope: { state: unknown }) => [
            slots.default?.(scope) ?? null,
            h(UITooltipArrow, { class: "ui-tooltip__arrow" }),
          ],
        },
      );
    };
  },
});
