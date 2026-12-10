import { defineComponent, h, type PropType } from "vue";
import {
  Combobox as UICombobox,
  ComboboxChip as UIComboboxChip,
  ComboboxChipRemove as UIComboboxChipRemove,
  ComboboxChips as UIComboboxChips,
  ComboboxContent as UIComboboxContent,
  ComboboxEmpty as UIComboboxEmpty,
  ComboboxGroup as UIComboboxGroup,
  ComboboxGroupLabel as UIComboboxGroupLabel,
  ComboboxInput as UIComboboxInput,
  ComboboxItem as UIComboboxItem,
  ComboboxItemIndicator as UIComboboxItemIndicator,
  ComboboxList as UIComboboxList,
  ComboboxSeparator as UIComboboxSeparator,
  ComboboxTrigger as UIComboboxTrigger,
  ComboboxValue as UIComboboxValue,
} from "@ui-sdk/vue/combobox";
import type {
  ComboboxContentProps as UIComboboxContentProps,
  ComboboxController,
  ComboboxValueProps as UIComboboxValueProps,
} from "@ui-sdk/vue/combobox";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/combobox/combobox.css";

export interface ComboboxProps {
  /** Controlled text in the search field. */
  inputValue?: string;
  /** Runs when the search field's text changes. */
  onInputValueChange?: (value: string) => void;
  query?: string;
  defaultQuery?: string;
  onQueryChange?: (query: string, details: unknown) => void;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean, details: unknown) => unknown;
  onOpenChangeComplete?: (open: boolean) => unknown;
  multiple?: boolean;
  value?: string | string[] | null;
  defaultValue?: string | string[] | null;
  onValueChange?: (value: string | string[] | null, details: unknown) => void;
  maxSelected?: number;
  items?: unknown;
  emptyItems?: unknown;
  filter?: unknown;
  itemToValue?: (value: unknown) => string;
  itemToLabel?: (value: unknown) => string;
  isItemEqualToValue?: (itemValue: unknown, value: unknown) => boolean;
  autoHighlight?: boolean | "always" | "selected";
  keepQuery?: boolean;
  pendingAnnouncement?: string;
  allowCustomValue?: boolean;
  status?: unknown;
  onHighlight?: (value: unknown, details: unknown) => unknown;
  onLoadMore?: () => unknown;
  announcement?: (change: unknown) => string | null | undefined;
  loop?: boolean;
  modal?: boolean | "pointer";
  presentation?: "popover" | "sheet" | "auto";
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  name?: string;
  form?: string;
  controller?: ComboboxController<string, boolean | undefined>;
  container?: Element | DocumentFragment | null;
  dismissible?: boolean;
  debug?: boolean;
}

/**
 * shadcn-shaped combobox on the ui-sdk combobox behavior: filtered listbox,
 * keyboard selection, and chips for `multiple`.
 */
export const Combobox = defineComponent({
  name: "Combobox",
  inheritAttrs: false,
  props: {
    inputValue: { type: String, default: undefined },
    onInputValueChange: {
      type: Function as PropType<(value: string) => void>,
      default: undefined,
    },
    query: { type: String, default: undefined },
    defaultQuery: { type: String, default: undefined },
    onQueryChange: {
      type: Function as PropType<(query: string, details: unknown) => void>,
      default: undefined,
    },
    open: { type: Boolean, default: undefined },
    defaultOpen: { type: Boolean, default: undefined },
    onOpenChange: {
      type: Function as PropType<(open: boolean, details: unknown) => unknown>,
      default: undefined,
    },
    onOpenChangeComplete: {
      type: Function as PropType<(open: boolean) => unknown>,
      default: undefined,
    },
    multiple: { type: Boolean, default: undefined },
    value: { type: [String, Array] as PropType<string | string[] | null>, default: undefined },
    defaultValue: {
      type: [String, Array] as PropType<string | string[] | null>,
      default: undefined,
    },
    onValueChange: {
      type: Function as PropType<(value: string | string[] | null, details: unknown) => void>,
      default: undefined,
    },
    maxSelected: { type: Number, default: undefined },
    items: { type: [Object, Array] as PropType<unknown>, default: undefined },
    emptyItems: { type: [Object, Array] as PropType<unknown>, default: undefined },
    filter: { type: [Function, String, Boolean] as PropType<unknown>, default: undefined },
    itemToValue: { type: Function as PropType<(value: unknown) => string>, default: undefined },
    itemToLabel: { type: Function as PropType<(value: unknown) => string>, default: undefined },
    isItemEqualToValue: {
      type: Function as PropType<(itemValue: unknown, value: unknown) => boolean>,
      default: undefined,
    },
    autoHighlight: {
      type: [Boolean, String] as PropType<boolean | "always" | "selected">,
      default: undefined,
    },
    keepQuery: { type: Boolean, default: undefined },
    pendingAnnouncement: { type: String, default: undefined },
    allowCustomValue: { type: Boolean, default: undefined },
    status: { type: null, default: undefined },
    onHighlight: {
      type: Function as PropType<(value: unknown, details: unknown) => unknown>,
      default: undefined,
    },
    onLoadMore: { type: Function as PropType<() => unknown>, default: undefined },
    announcement: {
      type: Function as PropType<(change: unknown) => string | null | undefined>,
      default: undefined,
    },
    loop: { type: Boolean, default: undefined },
    modal: { type: [Boolean, String] as PropType<boolean | "pointer">, default: undefined },
    presentation: {
      type: String as PropType<"popover" | "sheet" | "auto">,
      default: undefined,
    },
    disabled: { type: Boolean, default: undefined },
    readOnly: { type: Boolean, default: undefined },
    required: { type: Boolean, default: undefined },
    name: { type: String, default: undefined },
    form: { type: String, default: undefined },
    controller: {
      type: Object as PropType<ComboboxController<string, boolean | undefined>>,
      default: undefined,
    },
    container: { type: Object as PropType<Element | DocumentFragment | null>, default: undefined },
    dismissible: { type: Boolean, default: undefined },
    debug: { type: Boolean, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const query = props.inputValue === undefined ? props.query : props.inputValue;
      const onQueryChange = props.onInputValueChange
        ? (value: string) => props.onInputValueChange?.(value)
        : props.onQueryChange;
      return h(
        UICombobox,
        {
          ...attrs,
          query,
          defaultQuery: props.defaultQuery,
          onQueryChange,
          open: props.open,
          defaultOpen: props.defaultOpen,
          onOpenChange: props.onOpenChange,
          onOpenChangeComplete: props.onOpenChangeComplete,
          multiple: props.multiple,
          value: props.value,
          defaultValue: props.defaultValue,
          onValueChange: props.onValueChange,
          maxSelected: props.maxSelected,
          items: props.items,
          emptyItems: props.emptyItems,
          filter: props.filter,
          itemToValue: props.itemToValue,
          itemToLabel: props.itemToLabel,
          isItemEqualToValue: props.isItemEqualToValue,
          autoHighlight: props.autoHighlight,
          keepQuery: props.keepQuery,
          pendingAnnouncement: props.pendingAnnouncement,
          allowCustomValue: props.allowCustomValue,
          status: props.status,
          onHighlight: props.onHighlight,
          onLoadMore: props.onLoadMore,
          announcement: props.announcement,
          loop: props.loop,
          modal: props.modal,
          presentation: props.presentation,
          disabled: props.disabled,
          readOnly: props.readOnly,
          required: props.required,
          name: props.name,
          form: props.form,
          controller: props.controller,
          container: props.container,
          dismissible: props.dismissible,
          debug: props.debug,
        },
        slots,
      );
    };
  },
});

export interface ComboboxInputProps {
  unstyled?: boolean;
  className?: string;
  placeholder?: string;
}

export const ComboboxInput = defineComponent({
  name: "ComboboxInput",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    placeholder: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-combobox__input", props.className, attrClass as string | undefined);
      return h(UIComboboxInput, {
        ...rest,
        placeholder: props.placeholder,
        class: classValue || undefined,
      });
    };
  },
});

export interface ComboboxTriggerProps {
  unstyled?: boolean;
  className?: string;
}

export const ComboboxTrigger = defineComponent({
  name: "ComboboxTrigger",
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
        : cn("ui-combobox__trigger", props.className, attrClass as string | undefined);
      return h(UIComboboxTrigger, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export interface ComboboxContentProps {
  unstyled?: boolean;
  className?: string;
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
  sideOffset?: number;
  alignOffset?: number;
  collisionPadding?: number;
  arrowPadding?: number;
  anchor?: unknown;
  keepMounted?: boolean;
  container?: Element | DocumentFragment | null;
}

export const ComboboxContent = defineComponent({
  name: "ComboboxContent",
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
    keepMounted: { type: Boolean, default: undefined },
    container: { type: Object as PropType<Element | DocumentFragment | null>, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-combobox__content", props.className, attrClass as string | undefined);
      return h(
        UIComboboxContent,
        {
          ...rest,
          side: props.side,
          align: props.align,
          sideOffset: props.sideOffset,
          alignOffset: props.alignOffset,
          collisionPadding: props.collisionPadding,
          arrowPadding: props.arrowPadding,
          anchor: props.anchor,
          keepMounted: props.keepMounted,
          container: props.container,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export interface ComboboxListProps {
  unstyled?: boolean;
  className?: string;
}

export const ComboboxList = defineComponent({
  name: "ComboboxList",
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
        : cn("ui-combobox__list", props.className, attrClass as string | undefined);
      return h(UIComboboxList, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export interface ComboboxItemProps {
  unstyled?: boolean;
  className?: string;
  value: string;
  label?: string;
  keywords?: string[];
  disabled?: boolean;
  index?: number;
}

export const ComboboxItem = defineComponent({
  name: "ComboboxItem",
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
        : cn("ui-combobox__item", props.className, attrClass as string | undefined);
      return h(
        UIComboboxItem,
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
              UIComboboxItemIndicator,
              {
                class: props.unstyled ? undefined : "ui-combobox__indicator",
                "aria-hidden": "true",
              },
              () =>
                h(
                  "svg",
                  {
                    class: "ui-combobox__check",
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

export interface ComboboxGroupProps {
  unstyled?: boolean;
  className?: string;
}

export const ComboboxGroup = defineComponent({
  name: "ComboboxGroup",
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
        : cn("ui-combobox__group", props.className, attrClass as string | undefined);
      return h(UIComboboxGroup, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export interface ComboboxLabelProps {
  unstyled?: boolean;
  className?: string;
}

export const ComboboxLabel = defineComponent({
  name: "ComboboxLabel",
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
        : cn("ui-combobox__label", props.className, attrClass as string | undefined);
      return h(UIComboboxGroupLabel, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export interface ComboboxEmptyProps {
  unstyled?: boolean;
  className?: string;
}

export const ComboboxEmpty = defineComponent({
  name: "ComboboxEmpty",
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
        : cn("ui-combobox__empty", props.className, attrClass as string | undefined);
      return h(UIComboboxEmpty, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export interface ComboboxSeparatorProps {
  unstyled?: boolean;
  className?: string;
}

export const ComboboxSeparator = defineComponent({
  name: "ComboboxSeparator",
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
        : cn("ui-combobox__separator", props.className, attrClass as string | undefined);
      return h(UIComboboxSeparator, { ...rest, class: classValue || undefined });
    };
  },
});

export interface ComboboxChipsProps {
  unstyled?: boolean;
  className?: string;
}

export const ComboboxChips = defineComponent({
  name: "ComboboxChips",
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
        : cn("ui-combobox__chips", props.className, attrClass as string | undefined);
      return h(UIComboboxChips, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export interface ComboboxChipProps {
  unstyled?: boolean;
  className?: string;
  /** Shows a button that removes this value. */
  showRemove?: boolean;
  value?: unknown;
}

export const ComboboxChip = defineComponent({
  name: "ComboboxChip",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    showRemove: { type: Boolean, default: true },
    value: { type: null, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-combobox__chip", props.className, attrClass as string | undefined);
      return h(
        UIComboboxChip,
        { ...rest, value: props.value, class: classValue || undefined },
        {
          default: () => [
            ...(slots.default ? slots.default() : []),
            props.showRemove
              ? h(
                  UIComboboxChipRemove,
                  {
                    class: props.unstyled ? undefined : "ui-combobox__chip-remove",
                    "aria-label": "Remove",
                  },
                  () => h("span", { "aria-hidden": "true" }, "\u00d7"),
                )
              : null,
          ],
        },
      );
    };
  },
});

export interface ComboboxChipsInputProps {
  unstyled?: boolean;
  className?: string;
  placeholder?: string;
}

export const ComboboxChipsInput = defineComponent({
  name: "ComboboxChipsInput",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    placeholder: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-combobox__chips-input", props.className, attrClass as string | undefined);
      return h(UIComboboxInput, {
        ...rest,
        placeholder: props.placeholder,
        class: classValue || undefined,
      });
    };
  },
});

export interface ComboboxValueProps {
  unstyled?: boolean;
  className?: string;
  maxLabels?: number;
  getMoreLabel?: (count: number) => string;
}

export const ComboboxValue = defineComponent({
  name: "ComboboxValue",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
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
        : cn("ui-combobox__value", props.className, attrClass as string | undefined);
      return h("span", { ...rest, class: classValue || undefined }, [
        h(
          UIComboboxValue,
          {
            maxLabels: props.maxLabels as UIComboboxValueProps["maxLabels"],
            getMoreLabel: props.getMoreLabel as UIComboboxValueProps["getMoreLabel"],
          },
          slots,
        ),
      ]);
    };
  },
});
