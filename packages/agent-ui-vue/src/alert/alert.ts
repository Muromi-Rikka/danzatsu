import { defineComponent, h, type PropType } from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/alert/alert.css";

export type AlertVariant = "default" | "destructive";

export interface AlertProps {
  /** Visual treatment; rendered as `data-variant` for the stylesheet. */
  variant?: AlertVariant;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

interface AlertPartProps {
  unstyled?: boolean;
  className?: string;
}

/**
 * shadcn-shaped alert: a static callout that stays visible until dismissed
 * by the surrounding content.
 */
export const Alert = defineComponent({
  name: "Alert",
  inheritAttrs: false,
  props: {
    variant: { type: String as PropType<AlertVariant>, default: "default" },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const styled = !props.unstyled;
      return h(
        "div",
        {
          role: "alert",
          ...rest,
          "data-variant": styled ? props.variant : undefined,
          class: styled
            ? cn("ui-alert", props.className, attrClass as string | undefined)
            : cn(props.className, attrClass as string | undefined),
        },
        slots.default?.(),
      );
    };
  },
});

export const AlertTitle = defineComponent({
  name: "AlertTitle",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      return h(
        "div",
        {
          ...rest,
          class: props.unstyled
            ? cn(props.className, attrClass as string | undefined)
            : cn("ui-alert__title", props.className, attrClass as string | undefined),
        },
        slots.default?.(),
      );
    };
  },
});

export const AlertDescription = defineComponent({
  name: "AlertDescription",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      return h(
        "div",
        {
          ...rest,
          class: props.unstyled
            ? cn(props.className, attrClass as string | undefined)
            : cn("ui-alert__description", props.className, attrClass as string | undefined),
        },
        slots.default?.(),
      );
    };
  },
});
