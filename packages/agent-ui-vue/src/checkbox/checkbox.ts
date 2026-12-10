import { defineComponent, h, type PropType, type VNode } from "vue";
import {
  Checkbox as UICheckbox,
  CheckboxIndicator as UICheckboxIndicator,
} from "@ui-sdk/vue/checkbox";
import type { CheckboxController, CheckedState } from "@ui-sdk/vue/checkbox";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/checkbox/checkbox.css";

export interface CheckboxProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  /** Merged into the indicator's class. */
  indicatorClassName?: string;
  /** Whether it's checked: `true`, `false` or `"indeterminate"`. */
  checked?: CheckedState;
  /** The checked state at first, when uncontrolled. */
  defaultChecked?: CheckedState;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  name?: string;
  value?: string;
  form?: string;
  parent?: boolean;
  debug?: boolean;
  controller?: CheckboxController;
  children?: VNode | string | number | null;
  onCheckedChange?: (checked: CheckedState, details: unknown) => unknown;
}

/**
 * shadcn-shaped checkbox: the ui-sdk control handles the native input, Space
 * and the mixed state; the indicator is part of this component.
 */
export const Checkbox = defineComponent({
  name: "Checkbox",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    indicatorClassName: { type: String, default: undefined },
    checked: { type: [Boolean, String] as PropType<CheckedState>, default: undefined },
    defaultChecked: { type: [Boolean, String] as PropType<CheckedState>, default: undefined },
    disabled: { type: Boolean, default: undefined },
    readOnly: { type: Boolean, default: undefined },
    required: { type: Boolean, default: undefined },
    name: { type: String, default: undefined },
    value: { type: String, default: undefined },
    form: { type: String, default: undefined },
    parent: { type: Boolean, default: undefined },
    debug: { type: Boolean, default: undefined },
    controller: { type: Object as PropType<CheckboxController>, default: undefined },
    onCheckedChange: {
      type: Function as PropType<(checked: CheckedState, details: unknown) => unknown>,
      default: undefined,
    },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const styled = !props.unstyled;
      return h(
        UICheckbox,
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
          parent: props.parent,
          debug: props.debug,
          controller: props.controller,
          onCheckedChange: props.onCheckedChange,
          class: styled
            ? cn("ui-checkbox", props.className, attrClass as string | undefined)
            : cn(props.className, attrClass as string | undefined),
        },
        {
          default: () =>
            h(
              UICheckboxIndicator,
              {
                class: styled
                  ? cn("ui-checkbox__indicator", props.indicatorClassName)
                  : props.indicatorClassName,
              },
              slots,
            ),
        },
      );
    };
  },
});
