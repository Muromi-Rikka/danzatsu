import { defineComponent, h, type PropType, type VNode } from "vue";
import { Switch as UISwitch, SwitchThumb as UISwitchThumb } from "@ui-sdk/vue/switch";
import type { SwitchController } from "@ui-sdk/vue/switch";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/switch/switch.css";

export type SwitchSize = "default" | "sm";

export interface SwitchProps {
  /** Control height; rendered as `data-size`. */
  size?: SwitchSize;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  checked?: boolean;
  defaultChecked?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  name?: string;
  value?: string;
  form?: string;
  debug?: boolean;
  controller?: SwitchController;
  children?: VNode | string | number | null;
  onCheckedChange?: (checked: boolean, details: unknown) => unknown;
}

/**
 * shadcn-shaped switch: the ui-sdk control owns the native input and Space
 * handling; the thumb slides from the control's state attributes.
 */
export const Switch = defineComponent({
  name: "Switch",
  inheritAttrs: false,
  props: {
    size: { type: String as PropType<SwitchSize>, default: "default" },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    checked: { type: Boolean, default: undefined },
    defaultChecked: { type: Boolean, default: undefined },
    disabled: { type: Boolean, default: undefined },
    readOnly: { type: Boolean, default: undefined },
    required: { type: Boolean, default: undefined },
    name: { type: String, default: undefined },
    value: { type: String, default: undefined },
    form: { type: String, default: undefined },
    debug: { type: Boolean, default: undefined },
    controller: { type: Object as PropType<SwitchController>, default: undefined },
    onCheckedChange: {
      type: Function as PropType<(checked: boolean, details: unknown) => unknown>,
      default: undefined,
    },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const styled = !props.unstyled;
      return h(
        UISwitch,
        {
          ...rest,
          checked: props.checked,
          defaultChecked: props.defaultChecked,
          disabled: props.disabled,
          readOnly: props.readOnly,
          required: props.required,
          name: props.name,
          value: props.value,
          form: props.form,
          debug: props.debug,
          controller: props.controller,
          onCheckedChange: props.onCheckedChange,
          "data-size": styled ? props.size : undefined,
          class: styled
            ? cn("ui-switch", props.className, attrClass as string | undefined)
            : cn(props.className, attrClass as string | undefined),
        },
        {
          default: () =>
            h(UISwitchThumb, { class: styled ? cn("ui-switch__thumb") : undefined }, slots),
        },
      );
    };
  },
});
