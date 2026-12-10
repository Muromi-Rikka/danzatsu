import { defineComponent, h, type PropType, type VNode } from "vue";
import { Toggle as UIToggle, ToggleGroup as UIToggleGroup } from "@ui-sdk/vue/toggle";
import type { ToggleController, ToggleGroupController } from "@ui-sdk/vue/toggle";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/toggle-group/toggle-group.css";

export type ToggleGroupType = "single" | "multiple";
export type ToggleGroupVariant = "default" | "outline";
export type ToggleGroupSize = "default" | "sm" | "lg";

export interface ToggleGroupProps {
  /** One pressed item, or several. */
  type?: ToggleGroupType;
  /** The pressed value(s); a string for `single`, an array for `multiple`. */
  value?: string | string[];
  defaultValue?: string | string[];
  onValueChange?: (value: string | string[]) => void;
  /** Visual treatment applied to every item through the group attribute. */
  variant?: ToggleGroupVariant;
  /** Control height applied to every item through the group attribute. */
  size?: ToggleGroupSize;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  deselectable?: boolean;
  orientation?: "horizontal" | "vertical";
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  name?: string;
  form?: string;
  debug?: boolean;
  controller?: ToggleGroupController;
  children?: VNode | string | number | null;
}

export interface ToggleGroupItemProps {
  /** Overrides the group's visual treatment for this item. */
  variant?: ToggleGroupVariant;
  /** Overrides the group's control height for this item. */
  size?: ToggleGroupSize;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  value?: string;
  pressed?: boolean;
  defaultPressed?: boolean;
  onPressedChange?: (pressed: boolean, details: unknown) => unknown;
  disabled?: boolean;
  focusableWhenDisabled?: boolean;
  debug?: boolean;
  controller?: ToggleController;
  children?: VNode | string | number | null;
}

function toArray(value: string | string[] | undefined): string[] | undefined {
  if (value === undefined) return undefined;
  return Array.isArray(value) ? value : [value];
}

/**
 * shadcn-shaped toggle group: the ui-sdk group owns the single tab stop and
 * the arrow keys; `type` maps to its `multiple` option.
 */
export const ToggleGroup = defineComponent({
  name: "ToggleGroup",
  inheritAttrs: false,
  props: {
    type: { type: String as PropType<ToggleGroupType>, default: "single" },
    value: { type: [String, Array] as PropType<string | string[]>, default: undefined },
    defaultValue: { type: [String, Array] as PropType<string | string[]>, default: undefined },
    onValueChange: {
      type: Function as PropType<(value: string | string[]) => void>,
      default: undefined,
    },
    variant: { type: String as PropType<ToggleGroupVariant>, default: "default" },
    size: { type: String as PropType<ToggleGroupSize>, default: "default" },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    deselectable: { type: Boolean, default: undefined },
    orientation: { type: String as PropType<"horizontal" | "vertical">, default: undefined },
    disabled: { type: Boolean, default: undefined },
    readOnly: { type: Boolean, default: undefined },
    required: { type: Boolean, default: undefined },
    name: { type: String, default: undefined },
    form: { type: String, default: undefined },
    debug: { type: Boolean, default: undefined },
    controller: { type: Object as PropType<ToggleGroupController>, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const styled = !props.unstyled;
      const multiple = props.type === "multiple";
      return h(
        UIToggleGroup,
        {
          ...rest,
          multiple,
          value: toArray(props.value),
          defaultValue: toArray(props.defaultValue),
          onValueChange: (next: string[]) => {
            props.onValueChange?.(multiple ? next : (next[0] ?? ""));
          },
          deselectable: props.deselectable,
          orientation: props.orientation,
          disabled: props.disabled,
          readOnly: props.readOnly,
          required: props.required,
          name: props.name,
          form: props.form,
          debug: props.debug,
          controller: props.controller,
          "data-variant": styled ? props.variant : undefined,
          "data-size": styled ? props.size : undefined,
          class: styled
            ? cn("ui-toggle-group", props.className, attrClass as string | undefined)
            : cn(props.className, attrClass as string | undefined),
        },
        slots,
      );
    };
  },
});

export const ToggleGroupItem = defineComponent({
  name: "ToggleGroupItem",
  inheritAttrs: false,
  props: {
    variant: { type: String as PropType<ToggleGroupVariant>, default: undefined },
    size: { type: String as PropType<ToggleGroupSize>, default: undefined },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    value: { type: String, default: undefined },
    pressed: { type: Boolean, default: undefined },
    defaultPressed: { type: Boolean, default: undefined },
    onPressedChange: {
      type: Function as PropType<(pressed: boolean, details: unknown) => unknown>,
      default: undefined,
    },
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
          value: props.value,
          pressed: props.pressed,
          defaultPressed: props.defaultPressed,
          onPressedChange: props.onPressedChange,
          disabled: props.disabled,
          focusableWhenDisabled: props.focusableWhenDisabled,
          debug: props.debug,
          controller: props.controller,
          "data-variant": styled ? props.variant : undefined,
          "data-size": styled ? props.size : undefined,
          class: styled
            ? cn("ui-toggle-group__item", props.className, attrClass as string | undefined)
            : cn(props.className, attrClass as string | undefined),
        },
        slots,
      );
    };
  },
});
