import { defineComponent, h, type PropType } from "vue";
import {
  Command as UICommand,
  CommandEmpty as UICommandEmpty,
  CommandGroup as UICommandGroup,
  CommandInput as UICommandInput,
  CommandItem as UICommandItem,
  CommandList as UICommandList,
  CommandSeparator as UICommandSeparator,
  CommandShortcut as UICommandShortcut,
} from "@ui-sdk/vue/command";
import type {
  CommandController,
  CommandData,
  ListAnnouncement,
  SearchFilter,
} from "@ui-sdk/vue/command";
import {
  Dialog as UIDialog,
  DialogClose as UIDialogClose,
  DialogContent as UIDialogContent,
  DialogDescription as UIDialogDescription,
  DialogTitle as UIDialogTitle,
} from "@ui-sdk/vue/dialog";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/command/command.css";

export interface CommandProps {
  unstyled?: boolean;
  className?: string;
  value?: string | null;
  modelValue?: string | null;
  defaultValue?: string | null;
  query?: string;
  defaultQuery?: string;
  pages?: string[];
  defaultPages?: string[];
  pendingAnnouncement?: string;
  items?: CommandData;
  emptyItems?: CommandData;
  filter?: SearchFilter<string>;
  announcement?: (change: ListAnnouncement) => string | null | undefined;
  autoHighlight?: boolean;
  loop?: boolean;
  status?: unknown;
  controller?: CommandController;
  debug?: boolean;
  onAction?: (value: string, details: unknown) => unknown;
  onValueChange?: (value: string | null, details: unknown) => unknown;
  onQueryChange?: (query: string, details: unknown) => unknown;
  onPagesChange?: (pages: string[], details: unknown) => unknown;
  onLoadMore?: () => unknown;
}

/** A search field over an always-open list of commands, from ui-sdk command. */
export const Command = defineComponent({
  name: "Command",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    value: { type: String as PropType<string | null>, default: undefined },
    modelValue: { type: String as PropType<string | null>, default: undefined },
    defaultValue: { type: String as PropType<string | null>, default: undefined },
    query: { type: String, default: undefined },
    defaultQuery: { type: String, default: undefined },
    pages: { type: Array as PropType<string[]>, default: undefined },
    defaultPages: { type: Array as PropType<string[]>, default: undefined },
    pendingAnnouncement: { type: String, default: undefined },
    items: { type: Object as PropType<CommandData>, default: undefined },
    emptyItems: { type: Object as PropType<CommandData>, default: undefined },
    filter: { type: Function as PropType<SearchFilter<string>>, default: undefined },
    announcement: {
      type: Function as PropType<(change: ListAnnouncement) => string | null | undefined>,
      default: undefined,
    },
    autoHighlight: { type: Boolean, default: undefined },
    loop: { type: Boolean, default: undefined },
    status: { type: null, default: undefined },
    controller: { type: Object as PropType<CommandController>, default: undefined },
    debug: { type: Boolean, default: undefined },
    onAction: {
      type: Function as PropType<(value: string, details: unknown) => unknown>,
      default: undefined,
    },
    onValueChange: {
      type: Function as PropType<(value: string | null, details: unknown) => unknown>,
      default: undefined,
    },
    onQueryChange: {
      type: Function as PropType<(query: string, details: unknown) => unknown>,
      default: undefined,
    },
    onPagesChange: {
      type: Function as PropType<(pages: string[], details: unknown) => unknown>,
      default: undefined,
    },
    onLoadMore: {
      type: Function as PropType<() => unknown>,
      default: undefined,
    },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-command", props.className, attrClass as string | undefined);
      return h(
        UICommand,
        {
          ...rest,
          value: props.value,
          modelValue: props.modelValue,
          defaultValue: props.defaultValue,
          query: props.query,
          defaultQuery: props.defaultQuery,
          pages: props.pages,
          defaultPages: props.defaultPages,
          pendingAnnouncement: props.pendingAnnouncement,
          items: props.items,
          emptyItems: props.emptyItems,
          filter: props.filter,
          announcement: props.announcement,
          autoHighlight: props.autoHighlight,
          loop: props.loop,
          status: props.status,
          controller: props.controller,
          debug: props.debug,
          onAction: props.onAction,
          onValueChange: props.onValueChange,
          onQueryChange: props.onQueryChange,
          onPagesChange: props.onPagesChange,
          onLoadMore: props.onLoadMore,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export interface CommandInputProps {
  unstyled?: boolean;
  className?: string;
  placeholder?: string;
}

export const CommandInput = defineComponent({
  name: "CommandInput",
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
        : cn("ui-command__input", props.className, attrClass as string | undefined);
      return h(UICommandInput, {
        ...rest,
        placeholder: props.placeholder,
        class: classValue || undefined,
      });
    };
  },
});

export interface CommandListProps {
  unstyled?: boolean;
  className?: string;
}

export const CommandList = defineComponent({
  name: "CommandList",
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
        : cn("ui-command__list", props.className, attrClass as string | undefined);
      return h(UICommandList, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export interface CommandEmptyProps {
  unstyled?: boolean;
  className?: string;
}

export const CommandEmpty = defineComponent({
  name: "CommandEmpty",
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
        : cn("ui-command__empty", props.className, attrClass as string | undefined);
      return h(UICommandEmpty, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export interface CommandGroupProps {
  unstyled?: boolean;
  className?: string;
}

export const CommandGroup = defineComponent({
  name: "CommandGroup",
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
        : cn("ui-command__group", props.className, attrClass as string | undefined);
      return h(UICommandGroup, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export interface CommandItemProps {
  unstyled?: boolean;
  className?: string;
  value?: string;
  label?: string;
  disabled?: boolean;
  keywords?: string[];
}

export const CommandItem = defineComponent({
  name: "CommandItem",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    value: { type: String, default: undefined },
    label: { type: String, default: undefined },
    disabled: { type: Boolean, default: undefined },
    keywords: { type: Array as PropType<string[]>, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-command__item", props.className, attrClass as string | undefined);
      return h(
        UICommandItem,
        {
          ...rest,
          value: props.value,
          label: props.label,
          disabled: props.disabled,
          keywords: props.keywords,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export interface CommandShortcutProps {
  unstyled?: boolean;
  className?: string;
}

export const CommandShortcut = defineComponent({
  name: "CommandShortcut",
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
        : cn("ui-command__shortcut", props.className, attrClass as string | undefined);
      return h(UICommandShortcut, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export interface CommandSeparatorProps {
  unstyled?: boolean;
  className?: string;
}

export const CommandSeparator = defineComponent({
  name: "CommandSeparator",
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
        : cn("ui-command__separator", props.className, attrClass as string | undefined);
      return h(UICommandSeparator, { ...rest, class: classValue || undefined });
    };
  },
});

export interface CommandDialogProps {
  /** Names the dialog for screen readers. */
  title?: string;
  /** Describes the dialog for screen readers. */
  description?: string;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
  /** Shows the close button in the dialog's corner. */
  showCloseButton?: boolean;
  defaultOpen?: boolean;
  open?: boolean;
  modal?: boolean | "trap-focus";
  closeOnOutsidePress?: boolean;
  dismissible?: boolean;
  container?: unknown;
  pendingAnnouncement?: string;
  debug?: boolean;
  onOpenChange?: (open: boolean, details: unknown) => unknown;
}

/** A command palette: the ui-sdk dialog around a ui-sdk command list. */
export const CommandDialog = defineComponent({
  name: "CommandDialog",
  inheritAttrs: false,
  props: {
    title: { type: String, default: "Command Palette" },
    description: { type: String, default: "Search for a command to run..." },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    showCloseButton: { type: Boolean, default: true },
    defaultOpen: { type: Boolean, default: undefined },
    open: { type: Boolean, default: undefined },
    modal: { type: [Boolean, String] as PropType<boolean | "trap-focus">, default: undefined },
    closeOnOutsidePress: { type: Boolean, default: undefined },
    dismissible: { type: Boolean, default: undefined },
    container: { type: null, default: undefined },
    pendingAnnouncement: { type: String, default: undefined },
    debug: { type: Boolean, default: undefined },
    onOpenChange: {
      type: Function as PropType<(open: boolean, details: unknown) => unknown>,
      default: undefined,
    },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-command__dialog", props.className, attrClass as string | undefined);
      return h(
        UIDialog,
        {
          ...rest,
          defaultOpen: props.defaultOpen,
          open: props.open,
          modal: props.modal,
          closeOnOutsidePress: props.closeOnOutsidePress,
          dismissible: props.dismissible,
          container: props.container,
          pendingAnnouncement: props.pendingAnnouncement,
          debug: props.debug,
          onOpenChange: props.onOpenChange,
        },
        {
          default: () => [
            h(UIDialogContent, { class: classValue || undefined }, () => [
              h("div", { class: props.unstyled ? undefined : "ui-command__dialog-header" }, [
                h(
                  UIDialogTitle,
                  { class: props.unstyled ? undefined : "ui-command__dialog-title" },
                  () => props.title,
                ),
                h(
                  UIDialogDescription,
                  { class: props.unstyled ? undefined : "ui-command__dialog-description" },
                  () => props.description,
                ),
              ]),
              h(
                Command,
                {
                  unstyled: props.unstyled,
                  className: "ui-command__dialog-command",
                },
                slots,
              ),
              props.showCloseButton
                ? h(
                    UIDialogClose,
                    {
                      class: props.unstyled ? undefined : "ui-command__dialog-close",
                      "aria-label": "Close",
                    },
                    () => h("span", { "aria-hidden": "true" }, "\u00d7"),
                  )
                : null,
            ]),
          ],
        },
      );
    };
  },
});
