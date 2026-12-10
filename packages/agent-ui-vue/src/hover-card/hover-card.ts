import { defineComponent, h, type PropType } from "vue";
import {
  HoverCard as UIHoverCard,
  HoverCardContent as UIHoverCardContent,
  HoverCardTrigger as UIHoverCardTrigger,
} from "@ui-sdk/vue/hover-card";
import type { HoverCardController } from "@ui-sdk/vue/hover-card";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/hover-card/hover-card.css";

export interface HoverCardProps {
  open?: boolean;
  defaultOpen?: boolean;
  delay?: number;
  closeDelay?: number;
  disabled?: boolean;
  controller?: HoverCardController<unknown>;
  debug?: boolean;
  container?: Element | DocumentFragment | null;
  onOpenChange?: (open: boolean, details: unknown) => unknown;
  onOpenChangeComplete?: (open: boolean) => unknown;
}

/**
 * shadcn-shaped hover card on the ui-sdk hover-card behavior: hover and focus
 * delays, positioning and dismissal come from `@ui-sdk/vue`.
 */
export const HoverCard = defineComponent({
  name: "HoverCard",
  inheritAttrs: false,
  props: {
    open: { type: Boolean, default: undefined },
    defaultOpen: { type: Boolean, default: undefined },
    delay: { type: Number, default: undefined },
    closeDelay: { type: Number, default: undefined },
    disabled: { type: Boolean, default: undefined },
    controller: { type: Object as PropType<HoverCardController<unknown>>, default: undefined },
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
  },
  setup(props, { slots, attrs }) {
    return () => h(UIHoverCard, { ...attrs, ...props }, slots);
  },
});

export interface HoverCardTriggerProps {
  asChild?: boolean;
  unstyled?: boolean;
  className?: string;
  payload?: unknown;
}

export const HoverCardTrigger = defineComponent({
  name: "HoverCardTrigger",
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
        : cn("ui-hover-card__trigger", props.className, attrClass as string | undefined);
      return h(
        UIHoverCardTrigger,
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

export interface HoverCardContentProps {
  unstyled?: boolean;
  className?: string;
  side?: "top" | "bottom" | "left" | "right" | "start" | "end";
  align?: "start" | "center" | "end";
  sideOffset?: number;
  alignOffset?: number;
  collisionPadding?: number;
  arrowPadding?: number;
  anchor?: unknown;
  keepMounted?: boolean;
  container?: Element | DocumentFragment | null;
}

export const HoverCardContent = defineComponent({
  name: "HoverCardContent",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    side: {
      type: String as PropType<"top" | "bottom" | "left" | "right" | "start" | "end">,
      default: undefined,
    },
    align: { type: String as PropType<"start" | "center" | "end">, default: "center" },
    sideOffset: { type: Number, default: 4 },
    alignOffset: { type: Number, default: undefined },
    collisionPadding: { type: Number, default: undefined },
    arrowPadding: { type: Number, default: undefined },
    anchor: { default: undefined },
    keepMounted: { type: Boolean, default: undefined },
    container: { type: Object as PropType<Element | DocumentFragment | null>, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-hover-card__content", props.className, attrClass as string | undefined);
      return h(
        UIHoverCardContent,
        {
          ...rest,
          side: props.side,
          align: props.align,
          sideOffset: props.sideOffset,
          alignOffset: props.alignOffset,
          collisionPadding: props.collisionPadding,
          arrowPadding: props.arrowPadding,
          anchor: props.anchor,
          keepMounted: props.keepMounted,
          container: props.container,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});
