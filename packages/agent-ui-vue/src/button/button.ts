import { defineComponent, h, type PropType } from "vue";
import { Button as UIButton } from "@ui-sdk/vue/button";
import type { ButtonActionDetails } from "@ui-sdk/vue/button";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/button/button.css";

export type ButtonVariant = "default" | "secondary" | "destructive" | "outline" | "ghost" | "link";
export type ButtonSize =
  | "default"
  | "xs"
  | "sm"
  | "lg"
  | "icon"
  | "icon-xs"
  | "icon-sm"
  | "icon-lg";

export interface ButtonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  unstyled?: boolean;
  className?: string;
  disabled?: boolean;
  focusableWhenDisabled?: boolean;
  type?: "button" | "submit" | "reset";
  pendingAnnouncement?: string;
  debug?: boolean;
  /** Merges the part's props into the `render` slot's element instead of a `<button>`. */
  asChild?: boolean;
  onClick?: (event: MouseEvent, details: ButtonActionDetails) => unknown;
}

/**
 * shadcn-shaped button on the ui-sdk button behavior: pending state, disabled
 * focus handling, and `render`-based composition come from `@ui-sdk/vue`.
 */
export const Button = defineComponent({
  name: "Button",
  inheritAttrs: false,
  props: {
    variant: { type: String as PropType<ButtonVariant>, default: "default" },
    size: { type: String as PropType<ButtonSize>, default: "default" },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    disabled: { type: Boolean, default: false },
    focusableWhenDisabled: { type: Boolean, default: false },
    type: { type: String as PropType<"button" | "submit" | "reset">, default: "button" },
    pendingAnnouncement: { type: String, default: undefined },
    debug: { type: Boolean, default: false },
    asChild: { type: Boolean, default: false },
    onClick: {
      type: Function as PropType<(event: MouseEvent, details: ButtonActionDetails) => unknown>,
      default: undefined,
    },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const styled = !props.unstyled;
      const classValue = styled
        ? cn("ui-button", props.className, attrClass as string | undefined)
        : cn(props.className, attrClass as string | undefined);
      return h(
        UIButton,
        {
          ...rest,
          disabled: props.disabled || undefined,
          focusableWhenDisabled: props.focusableWhenDisabled || undefined,
          type: props.type,
          pendingAnnouncement: props.pendingAnnouncement,
          debug: props.debug || undefined,
          onClick: props.onClick,
          ...(styled ? { "data-variant": props.variant, "data-size": props.size } : {}),
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});
