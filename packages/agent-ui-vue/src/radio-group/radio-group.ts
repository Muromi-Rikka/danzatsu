import { defineComponent, h, type PropType, type VNode } from "vue";
import {
  Radio as UIRadio,
  RadioGroup as UIRadioGroup,
  RadioIndicator as UIRadioIndicator,
} from "@ui-sdk/vue/radio";
import type { RadioGroupController } from "@ui-sdk/vue/radio";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/radio-group/radio-group.css";

export interface RadioGroupProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  /** The checked radio's value. Pass it to control the group. */
  value?: string | null;
  /** The radio checked at first, when uncontrolled. */
  defaultValue?: string | null;
  onValueChange?: (value: string | null, details: unknown) => unknown;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  name?: string;
  form?: string;
  loop?: boolean;
  debug?: boolean;
  controller?: RadioGroupController;
  children?: VNode | string | number | null;
}

export interface RadioGroupItemProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  /** Merged into the indicator's class. */
  indicatorClassName?: string;
  /** What the group's value becomes when this item is checked. */
  value: string;
  disabled?: boolean;
  children?: VNode | string | number | null;
}

/**
 * shadcn-shaped radio group. Arrow keys, the single tab stop and the form
 * input come from the ui-sdk group; each item is a ui-sdk radio with its dot.
 */
export const RadioGroup = defineComponent({
  name: "RadioGroup",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    value: { type: String as PropType<string | null>, default: undefined },
    defaultValue: { type: String as PropType<string | null>, default: undefined },
    onValueChange: {
      type: Function as PropType<(value: string | null, details: unknown) => unknown>,
      default: undefined,
    },
    disabled: { type: Boolean, default: undefined },
    readOnly: { type: Boolean, default: undefined },
    required: { type: Boolean, default: undefined },
    name: { type: String, default: undefined },
    form: { type: String, default: undefined },
    loop: { type: Boolean, default: undefined },
    debug: { type: Boolean, default: undefined },
    controller: { type: Object as PropType<RadioGroupController>, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const styled = !props.unstyled;
      return h(
        UIRadioGroup,
        {
          ...rest,
          value: props.value,
          defaultValue: props.defaultValue,
          onValueChange: props.onValueChange,
          disabled: props.disabled,
          readOnly: props.readOnly,
          required: props.required,
          name: props.name,
          form: props.form,
          loop: props.loop,
          debug: props.debug,
          controller: props.controller,
          class: styled
            ? cn("ui-radio-group", props.className, attrClass as string | undefined)
            : cn(props.className, attrClass as string | undefined),
        },
        slots,
      );
    };
  },
});

export const RadioGroupItem = defineComponent({
  name: "RadioGroupItem",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    indicatorClassName: { type: String, default: undefined },
    value: { type: String, required: true },
    disabled: { type: Boolean, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const styled = !props.unstyled;
      return h(
        UIRadio,
        {
          ...rest,
          value: props.value,
          disabled: props.disabled,
          class: styled
            ? cn("ui-radio-group__item", props.className, attrClass as string | undefined)
            : cn(props.className, attrClass as string | undefined),
        },
        {
          default: () =>
            h(
              UIRadioIndicator,
              {
                class: styled
                  ? cn("ui-radio-group__indicator", props.indicatorClassName)
                  : props.indicatorClassName,
              },
              slots,
            ),
        },
      );
    };
  },
});
