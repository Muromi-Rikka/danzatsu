import { defineComponent, h, type PropType, type VNode } from "vue";
import { Toggle as UIToggle } from "@ui-sdk/vue/toggle";
import type { ToggleController } from "@ui-sdk/vue/toggle";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/toggle/toggle.css";

export type ToggleVariant = "default" | "outline";
export type ToggleSize = "default" | "sm" | "lg";

export interface ToggleProps {
  /** Visual treatment; rendered as `data-variant`. */
  variant?: ToggleVariant;
  /** Control height; rendered as `data-size`. */
  size?: ToggleSize;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  /** Whether it's pressed. Pass it to control the toggle. */
  pressed?: boolean;
  /** The pressed state at first, when uncontrolled. */
  defaultPressed?: boolean;
  onPressedChange?: (pressed: boolean, details: unknown) => unknown;
  /** Identifies the toggle inside a group. */
  value?: string;
  disabled?: boolean;
  focusableWhenDisabled?: boolean;
  debug?: boolean;
  controller?: ToggleController;
  children?: VNode | string | number | null;
}

/**
 * shadcn-shaped toggle. The pressed state, Space/Enter and the button role
 * come from the ui-sdk toggle.
 */
export const Toggle = defineComponent({
  name: "Toggle",
  inheritAttrs: false,
  props: {
    variant: { type: String as PropType<ToggleVariant>, default: "default" },
    size: { type: String as PropType<ToggleSize>, default: "default" },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    pressed: { type: Boolean, default: undefined },
    defaultPressed: { type: Boolean, default: undefined },
    onPressedChange: {
      type: Function as PropType<(pressed: boolean, details: unknown) => unknown>,
      default: undefined,
    },
    value: { type: String, default: undefined },
    disabled: { type: Boolean, default: undefined },
    focusableWhenDisabled: { type: Boolean, default: undefined },
    debug: { type: Boolean, default: undefined },
    controller: { type: Object as PropType<ToggleController>, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const styled = !props.unstyled;
      return h(
        UIToggle,
        {
          ...rest,
          pressed: props.pressed,
          defaultPressed: props.defaultPressed,
          onPressedChange: props.onPressedChange,
          value: props.value,
          disabled: props.disabled,
          focusableWhenDisabled: props.focusableWhenDisabled,
          debug: props.debug,
          controller: props.controller,
          "data-variant": styled ? props.variant : undefined,
          "data-size": styled ? props.size : undefined,
          class: styled
            ? cn("ui-toggle", props.className, attrClass as string | undefined)
            : cn(props.className, attrClass as string | undefined),
        },
        slots,
      );
    };
  },
});
