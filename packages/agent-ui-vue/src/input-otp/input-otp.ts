import { defineComponent, h, type PropType, type VNode } from "vue";
import {
  OTPInput as UIOTPInput,
  OTPInputGroup as UIOTPInputGroup,
  OTPInputSeparator as UIOTPInputSeparator,
  OTPInputSlot as UIOTPInputSlot,
} from "@ui-sdk/vue/otp-input";
import type { OTPInputController, OTPInputPattern } from "@ui-sdk/vue/otp-input";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/input-otp/input-otp.css";

export interface InputOTPProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string, details: unknown) => unknown;
  onValueCommit?: (value: string, details: unknown) => unknown;
  maxLength?: number;
  pattern?: OTPInputPattern;
  inputMode?: "numeric" | "text" | "decimal" | "tel" | "none";
  textAlign?: "start" | "center" | "end";
  autoComplete?: string;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  name?: string;
  form?: string;
  debug?: boolean;
  controller?: OTPInputController;
  children?: VNode | string | number | null;
}

export interface InputOTPGroupProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: VNode | string | number | null;
}

export interface InputOTPSlotProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  /** Which character of the code the slot shows, from 0. */
  index: number;
  children?: VNode | string | number | null;
}

export interface InputOTPSeparatorProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: VNode | string | number | null;
}

/**
 * shadcn-shaped one-time-code input. The ui-sdk input keeps the real textbox,
 * the active slot and the fake caret; each slot only carries styling.
 */
export const InputOTP = defineComponent({
  name: "InputOTP",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    value: { type: String, default: undefined },
    defaultValue: { type: String, default: undefined },
    onValueChange: {
      type: Function as PropType<(value: string, details: unknown) => unknown>,
      default: undefined,
    },
    onValueCommit: {
      type: Function as PropType<(value: string, details: unknown) => unknown>,
      default: undefined,
    },
    maxLength: { type: Number, default: undefined },
    pattern: { type: [String, Object] as PropType<OTPInputPattern>, default: undefined },
    inputMode: {
      type: String as PropType<"numeric" | "text" | "decimal" | "tel" | "none">,
      default: undefined,
    },
    textAlign: { type: String as PropType<"start" | "center" | "end">, default: undefined },
    autoComplete: { type: String, default: undefined },
    disabled: { type: Boolean, default: undefined },
    readOnly: { type: Boolean, default: undefined },
    required: { type: Boolean, default: undefined },
    name: { type: String, default: undefined },
    form: { type: String, default: undefined },
    debug: { type: Boolean, default: undefined },
    controller: { type: Object as PropType<OTPInputController>, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const styled = !props.unstyled;
      return h(
        UIOTPInput,
        {
          ...rest,
          value: props.value,
          defaultValue: props.defaultValue,
          onValueChange: props.onValueChange,
          onValueCommit: props.onValueCommit,
          maxLength: props.maxLength,
          pattern: props.pattern,
          inputMode: props.inputMode,
          textAlign: props.textAlign,
          autoComplete: props.autoComplete,
          disabled: props.disabled,
          readOnly: props.readOnly,
          required: props.required,
          name: props.name,
          form: props.form,
          debug: props.debug,
          controller: props.controller,
          class: styled
            ? cn("ui-input-otp", props.className, attrClass as string | undefined)
            : cn(props.className, attrClass as string | undefined),
        },
        slots,
      );
    };
  },
});

export const InputOTPGroup = defineComponent({
  name: "InputOTPGroup",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const styled = !props.unstyled;
      return h(
        UIOTPInputGroup,
        {
          ...rest,
          class: styled
            ? cn("ui-input-otp__group", props.className, attrClass as string | undefined)
            : cn(props.className, attrClass as string | undefined),
        },
        slots,
      );
    };
  },
});

export const InputOTPSlot = defineComponent({
  name: "InputOTPSlot",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    index: { type: Number, required: true },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const styled = !props.unstyled;
      return h(
        UIOTPInputSlot,
        {
          ...rest,
          index: props.index,
          class: styled
            ? cn("ui-input-otp__slot", props.className, attrClass as string | undefined)
            : cn(props.className, attrClass as string | undefined),
        },
        slots,
      );
    };
  },
});

export const InputOTPSeparator = defineComponent({
  name: "InputOTPSeparator",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const styled = !props.unstyled;
      return h(
        UIOTPInputSeparator,
        {
          ...rest,
          role: "separator",
          class: styled
            ? cn("ui-input-otp__separator", props.className, attrClass as string | undefined)
            : cn(props.className, attrClass as string | undefined),
        },
        slots,
      );
    };
  },
});
