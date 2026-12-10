import { defineComponent, h, type PropType } from "vue";
import {
  Select as UISelect,
  SelectContent as UISelectContent,
  SelectGroup as UISelectGroup,
  SelectGroupLabel as UISelectGroupLabel,
  SelectItem as UISelectItem,
  SelectItemIndicator as UISelectItemIndicator,
  SelectSeparator as UISelectSeparator,
  SelectTrigger as UISelectTrigger,
  SelectValue as UISelectValue,
} from "@ui-sdk/vue/select";
import type { ListData, SelectController, SelectValueChangeReason } from "@ui-sdk/vue/select";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/select/select.css";

export type SelectTriggerSize = "default" | "sm";

export interface SelectProps {
  /** Single selection only; the multi-select form is out of scope. */
  multiple?: false;
  /** The selected value when controlled; `null` selects nothing. */
  value?: string | null;
  /** The value selected at first when uncontrolled. */
  defaultValue?: string | null;
  /** Runs when a person, a form reset or a controller changes the value. */
  onValueChange?: (value: string | null, details: { reason: SelectValueChangeReason }) => void;
  /** The options the popup lists, with their labels. */
  items?: ListData;
  /** Whether the popup is open when controlled. */
  open?: boolean;
  /** Whether the popup is open at first. */
  defaultOpen?: boolean;
  /** Runs when the popup opens or closes. */
  onOpenChange?: (open: boolean, details: unknown) => void;
  /** Prevents interaction. */
  disabled?: boolean;
  /** Requires a value before the form submits. */
  required?: boolean;
  /** The submitted field name. */
  name?: string;
  /** Renders the popup into this element. */
  container?: Element | DocumentFragment | null;
}

/**
 * shadcn-shaped select on the ui-sdk select behavior: roving highlight in the
 * list, typeahead, and `aria-activedescendant` come from `@ui-sdk/vue`.
 */
export const Select = defineComponent({
  name: "Select",
  inheritAttrs: false,
  props: {
    multiple: { type: Boolean as PropType<boolean | undefined>, default: undefined },
    value: { type: String as PropType<string | null>, default: undefined },
    defaultValue: { type: String as PropType<string | null>, default: undefined },
    onValueChange: {
      type: Function as PropType<
        (value: string | null, details: { reason: SelectValueChangeReason }) => void
      >,
      default: undefined,
    },
    items: { type: Array as PropType<ListData>, default: undefined },
    open: { type: Boolean, default: undefined },
    defaultOpen: { type: Boolean, default: undefined },
    onOpenChange: {
      type: Function as PropType<(open: boolean, details: unknown) => void>,
      default: undefined,
    },
    disabled: { type: Boolean, default: undefined },
    required: { type: Boolean, default: undefined },
    name: { type: String, default: undefined },
    container: { type: Object as PropType<Element | DocumentFragment | null>, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () =>
      h(
        UISelect,
        {
          ...attrs,
          multiple: props.multiple,
          value: props.value,
          defaultValue: props.defaultValue,
          onValueChange: props.onValueChange,
          items: props.items,
          open: props.open,
          defaultOpen: props.defaultOpen,
          onOpenChange: props.onOpenChange,
          disabled: props.disabled,
          required: props.required,
          name: props.name,
          container: props.container,
        },
        slots,
      );
  },
});

export interface SelectTriggerProps {
  /** Control height; rendered as `data-size`. */
  size?: SelectTriggerSize;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
  disabled?: boolean;
  controller?: SelectController<string, false>;
}

export const SelectTrigger = defineComponent({
  name: "SelectTrigger",
  inheritAttrs: false,
  props: {
    size: { type: String as PropType<SelectTriggerSize>, default: "default" },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    disabled: { type: Boolean, default: undefined },
    controller: {
      type: Object as PropType<SelectController<string, false>>,
      default: undefined,
    },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const styled = !props.unstyled;
      const classValue = styled
        ? cn("ui-select__trigger", props.className, attrClass as string | undefined)
        : cn(props.className, attrClass as string | undefined);
      return h(
        UISelectTrigger,
        {
          ...rest,
          disabled: props.disabled,
          controller: props.controller,
          "data-size": styled ? props.size : undefined,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export interface SelectValueProps {
  unstyled?: boolean;
  className?: string;
  placeholder?: string;
  maxLabels?: number;
  getMoreLabel?: (count: number) => string;
}

export const SelectValue = defineComponent({
  name: "SelectValue",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    placeholder: { type: String, default: undefined },
    maxLabels: { type: Number, default: undefined },
    getMoreLabel: {
      type: Function as PropType<(count: number) => string>,
      default: undefined,
    },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-select__value", props.className, attrClass as string | undefined);
      return h(
        UISelectValue,
        {
          ...rest,
          placeholder: props.placeholder,
          maxLabels: props.maxLabels,
          getMoreLabel: props.getMoreLabel,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export interface SelectContentProps {
  unstyled?: boolean;
  className?: string;
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
  sideOffset?: number;
  alignOffset?: number;
  collisionPadding?: number;
  arrowPadding?: number;
  anchor?: unknown;
  alignItemWithTrigger?: boolean;
  keepMounted?: boolean;
  container?: Element | DocumentFragment | null;
}

export const SelectContent = defineComponent({
  name: "SelectContent",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    side: { type: String as PropType<"top" | "right" | "bottom" | "left">, default: undefined },
    align: { type: String as PropType<"start" | "center" | "end">, default: undefined },
    sideOffset: { type: Number, default: undefined },
    alignOffset: { type: Number, default: undefined },
    collisionPadding: { type: Number, default: undefined },
    arrowPadding: { type: Number, default: undefined },
    anchor: { type: null, default: undefined },
    alignItemWithTrigger: { type: Boolean, default: undefined },
    keepMounted: { type: Boolean, default: undefined },
    container: { type: Object as PropType<Element | DocumentFragment | null>, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-select__content", props.className, attrClass as string | undefined);
      return h(
        UISelectContent,
        {
          ...rest,
          side: props.side,
          align: props.align,
          sideOffset: props.sideOffset,
          alignOffset: props.alignOffset,
          collisionPadding: props.collisionPadding,
          arrowPadding: props.arrowPadding,
          anchor: props.anchor,
          alignItemWithTrigger: props.alignItemWithTrigger,
          keepMounted: props.keepMounted,
          container: props.container,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export interface SelectGroupProps {
  unstyled?: boolean;
  className?: string;
}

export const SelectGroup = defineComponent({
  name: "SelectGroup",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-select__group", props.className, attrClass as string | undefined);
      return h(UISelectGroup, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

/** The heading of a group inside the list. */
export interface SelectLabelProps {
  unstyled?: boolean;
  className?: string;
}

export const SelectLabel = defineComponent({
  name: "SelectLabel",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-select__label", props.className, attrClass as string | undefined);
      return h(UISelectGroupLabel, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export interface SelectItemProps {
  unstyled?: boolean;
  className?: string;
  value: string;
  label?: string;
  keywords?: string[];
  disabled?: boolean;
  index?: number;
}

export const SelectItem = defineComponent({
  name: "SelectItem",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    value: { type: String, required: true },
    label: { type: String, default: undefined },
    keywords: { type: Array as PropType<string[]>, default: undefined },
    disabled: { type: Boolean, default: undefined },
    index: { type: Number, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-select__item", props.className, attrClass as string | undefined);
      return h(
        UISelectItem,
        {
          ...rest,
          value: props.value,
          label: props.label,
          keywords: props.keywords,
          disabled: props.disabled,
          index: props.index,
          class: classValue || undefined,
        },
        {
          default: () => [
            ...(slots.default ? slots.default() : []),
            h(
              UISelectItemIndicator,
              {
                class: props.unstyled ? undefined : "ui-select__indicator",
                "aria-hidden": "true",
              },
              () =>
                h(
                  "svg",
                  {
                    class: "ui-select__check",
                    viewBox: "0 0 24 24",
                    fill: "none",
                    "aria-hidden": "true",
                  },
                  [
                    h("path", {
                      d: "M5 13l4 4L19 7",
                      stroke: "currentColor",
                      "stroke-width": "2",
                      "stroke-linecap": "round",
                      "stroke-linejoin": "round",
                    }),
                  ],
                ),
            ),
          ],
        },
      );
    };
  },
});

export interface SelectSeparatorProps {
  unstyled?: boolean;
  className?: string;
}

export const SelectSeparator = defineComponent({
  name: "SelectSeparator",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-select__separator", props.className, attrClass as string | undefined);
      return h(UISelectSeparator, { ...rest, class: classValue || undefined });
    };
  },
});
