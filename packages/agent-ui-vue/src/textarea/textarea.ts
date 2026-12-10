import { defineComponent, h, type PropType } from "vue";
import { Textarea as UITextarea } from "@ui-sdk/vue/textarea";
import type {
  InputController,
  InputValueChangeReason,
  TextareaSubmitDetails,
} from "@ui-sdk/vue/input";
import type { ChangeDetails } from "@ui-sdk/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/textarea/textarea.css";

export interface TextareaProps {
  autoResize?: boolean;
  submitShortcut?: "enter" | "mod+enter";
  onSubmit?: (value: string, details: TextareaSubmitDetails) => void;
  value?: string;
  defaultValue?: string;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  controller?: InputController;
  debug?: boolean;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
  onValueChange?: (value: string, details: ChangeDetails<InputValueChangeReason>) => unknown;
}

/**
 * shadcn-shaped multi-line field on the ui-sdk textarea behavior: controlled
 * values, change reasons and Field wiring come from `@ui-sdk/vue`.
 */
export const Textarea = defineComponent({
  name: "Textarea",
  inheritAttrs: false,
  props: {
    autoResize: { type: Boolean, default: false },
    submitShortcut: { type: String as PropType<"enter" | "mod+enter">, default: undefined },
    onSubmit: {
      type: Function as PropType<(value: string, details: TextareaSubmitDetails) => void>,
      default: undefined,
    },
    value: { type: String, default: undefined },
    defaultValue: { type: String, default: undefined },
    disabled: { type: Boolean, default: false },
    readOnly: { type: Boolean, default: false },
    required: { type: Boolean, default: false },
    controller: { type: Object as PropType<InputController>, default: undefined },
    debug: { type: Boolean, default: false },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    onValueChange: {
      type: Function as PropType<
        (value: string, details: ChangeDetails<InputValueChangeReason>) => unknown
      >,
      default: undefined,
    },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-textarea", props.className, attrClass as string | undefined);
      return h(UITextarea, {
        ...rest,
        autoResize: props.autoResize || undefined,
        submitShortcut: props.submitShortcut,
        onSubmit: props.onSubmit,
        value: props.value,
        defaultValue: props.defaultValue,
        disabled: props.disabled || undefined,
        readOnly: props.readOnly || undefined,
        required: props.required || undefined,
        controller: props.controller,
        debug: props.debug || undefined,
        onValueChange: props.onValueChange,
        class: classValue || undefined,
      });
    };
  },
});
