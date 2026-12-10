import { defineComponent, h, type PropType, type VNode } from "vue";
import {
  Field as UIField,
  FieldDescription as UIFieldDescription,
  FieldError as UIFieldError,
  FieldGroup as UIFieldGroup,
  FieldLabel as UIFieldLabel,
  FieldLegend as UIFieldLegend,
  FieldSet as UIFieldSet,
} from "@ui-sdk/vue/field";
import type { ValidityKey } from "@ui-sdk/vue/field";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/field/field.css";

export type FieldOrientation = "vertical" | "horizontal";
export type FieldLegendVariant = "legend" | "label";

export interface FieldProps {
  /** Stack the label and control, or place them side by side. */
  orientation?: FieldOrientation;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  name?: string;
  disabled?: boolean;
  invalid?: boolean;
  debug?: boolean;
  children?: VNode | string | number | null;
}

export interface FieldLabelProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: VNode | string | number | null;
}

export interface FieldDescriptionProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: VNode | string | number | null;
}

export interface FieldErrorProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  match?: boolean | ValidityKey;
  children?: VNode | string | number | null;
}

export interface FieldGroupProps {
  /** Stack the fields, or place them side by side. */
  orientation?: FieldOrientation;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: VNode | string | number | null;
}

export interface FieldLegendProps {
  /** Legend sized text, or label sized text. */
  variant?: FieldLegendVariant;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: VNode | string | number | null;
}

export interface FieldSetProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  disabled?: boolean;
  debug?: boolean;
  children?: VNode | string | number | null;
}

export interface FieldContentProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: VNode | string | number | null;
}

export interface FieldTitleProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: VNode | string | number | null;
}

export interface FieldSeparatorProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: VNode | string | number | null;
}

/** A field: the ui-sdk primitive wires the label, description and errors to the control by id. */
export const Field = defineComponent({
  name: "Field",
  inheritAttrs: false,
  props: {
    orientation: { type: String as PropType<FieldOrientation>, default: "vertical" },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    name: { type: String, default: undefined },
    disabled: { type: Boolean, default: undefined },
    invalid: { type: Boolean, default: undefined },
    debug: { type: Boolean, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const styled = !props.unstyled;
      return h(
        UIField,
        {
          ...rest,
          name: props.name,
          disabled: props.disabled,
          invalid: props.invalid,
          debug: props.debug,
          "data-orientation": styled ? props.orientation : undefined,
          class: styled
            ? cn("ui-field", props.className, attrClass as string | undefined)
            : cn(props.className, attrClass as string | undefined),
        },
        slots,
      );
    };
  },
});

export const FieldLabel = defineComponent({
  name: "FieldLabel",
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
        UIFieldLabel,
        {
          ...rest,
          class: styled
            ? cn("ui-field__label", props.className, attrClass as string | undefined)
            : cn(props.className, attrClass as string | undefined),
        },
        slots,
      );
    };
  },
});

export const FieldDescription = defineComponent({
  name: "FieldDescription",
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
        UIFieldDescription,
        {
          ...rest,
          class: styled
            ? cn("ui-field__description", props.className, attrClass as string | undefined)
            : cn(props.className, attrClass as string | undefined),
        },
        slots,
      );
    };
  },
});

export const FieldError = defineComponent({
  name: "FieldError",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    match: { type: [Boolean, String] as PropType<boolean | ValidityKey>, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const styled = !props.unstyled;
      return h(
        UIFieldError,
        {
          ...rest,
          match: props.match,
          class: styled
            ? cn("ui-field__error", props.className, attrClass as string | undefined)
            : cn(props.className, attrClass as string | undefined),
        },
        slots,
      );
    };
  },
});

export const FieldGroup = defineComponent({
  name: "FieldGroup",
  inheritAttrs: false,
  props: {
    orientation: { type: String as PropType<FieldOrientation>, default: "vertical" },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const styled = !props.unstyled;
      return h(
        UIFieldGroup,
        {
          ...rest,
          "data-orientation": styled ? props.orientation : undefined,
          class: styled
            ? cn("ui-field__group", props.className, attrClass as string | undefined)
            : cn(props.className, attrClass as string | undefined),
        },
        slots,
      );
    };
  },
});

export const FieldLegend = defineComponent({
  name: "FieldLegend",
  inheritAttrs: false,
  props: {
    variant: { type: String as PropType<FieldLegendVariant>, default: "legend" },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const styled = !props.unstyled;
      return h(
        UIFieldLegend,
        {
          ...rest,
          "data-variant": styled ? props.variant : undefined,
          class: styled
            ? cn("ui-field__legend", props.className, attrClass as string | undefined)
            : cn(props.className, attrClass as string | undefined),
        },
        slots,
      );
    };
  },
});

export const FieldSet = defineComponent({
  name: "FieldSet",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    disabled: { type: Boolean, default: undefined },
    debug: { type: Boolean, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const styled = !props.unstyled;
      return h(
        UIFieldSet,
        {
          ...rest,
          disabled: props.disabled,
          debug: props.debug,
          class: styled
            ? cn("ui-field__set", props.className, attrClass as string | undefined)
            : cn(props.className, attrClass as string | undefined),
        },
        slots,
      );
    };
  },
});

export const FieldContent = defineComponent({
  name: "FieldContent",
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
        "div",
        {
          ...rest,
          class: styled
            ? cn("ui-field__content", props.className, attrClass as string | undefined)
            : cn(props.className, attrClass as string | undefined),
        },
        slots.default?.(),
      );
    };
  },
});

export const FieldTitle = defineComponent({
  name: "FieldTitle",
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
        "div",
        {
          ...rest,
          class: styled
            ? cn("ui-field__title", props.className, attrClass as string | undefined)
            : cn(props.className, attrClass as string | undefined),
        },
        slots.default?.(),
      );
    };
  },
});

export const FieldSeparator = defineComponent({
  name: "FieldSeparator",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const styled = !props.unstyled;
      const content = slots.default?.();
      const hasContent =
        content !== undefined &&
        content !== null &&
        (Array.isArray(content) ? content.length > 0 : String(content) !== "");
      return h(
        "div",
        {
          ...rest,
          "data-content": hasContent ? "true" : "false",
          class: styled
            ? cn("ui-field__separator", props.className, attrClass as string | undefined)
            : cn(props.className, attrClass as string | undefined),
        },
        [
          styled ? h("div", { class: "ui-field__separator-line", "aria-hidden": "true" }) : null,
          hasContent
            ? h("span", { class: styled ? cn("ui-field__separator-content") : undefined }, content)
            : null,
        ],
      );
    };
  },
});
