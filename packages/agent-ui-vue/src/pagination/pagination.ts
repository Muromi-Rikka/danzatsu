import { defineComponent, h, type PropType } from "vue";
import {
  Pagination as UIPagination,
  PaginationEllipsis as UIPaginationEllipsis,
  PaginationItem as UIPaginationItem,
  PaginationLink as UIPaginationLink,
  PaginationList as UIPaginationList,
  PaginationNext as UIPaginationNext,
  PaginationPrevious as UIPaginationPrevious,
} from "@ui-sdk/vue/pagination";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/pagination/pagination.css";

export interface PaginationProps {
  page?: number;
  defaultPage?: number;
  pageCount?: number;
  total?: number;
  pageSize?: number;
  siblings?: number;
  boundaries?: number;
  getHref?: (page: number) => string;
  disabled?: boolean;
  controller?: unknown;
  debug?: boolean;
  onPageChange?: (page: number, details: unknown) => unknown;
  unstyled?: boolean;
  className?: string;
}

export interface PaginationContentProps {
  unstyled?: boolean;
  className?: string;
}

export interface PaginationItemProps {
  unstyled?: boolean;
  className?: string;
}

export interface PaginationPreviousProps {
  unstyled?: boolean;
  className?: string;
}

export interface PaginationNextProps {
  unstyled?: boolean;
  className?: string;
}

export interface PaginationEllipsisProps {
  unstyled?: boolean;
  className?: string;
}

/** shadcn-shaped pagination on the ui-sdk pagination behavior. */
export const Pagination = defineComponent({
  name: "Pagination",
  inheritAttrs: false,
  props: {
    page: { type: Number, default: undefined },
    defaultPage: { type: Number, default: undefined },
    pageCount: { type: Number, default: undefined },
    total: { type: Number, default: undefined },
    pageSize: { type: Number, default: undefined },
    siblings: { type: Number, default: undefined },
    boundaries: { type: Number, default: undefined },
    getHref: { type: Function as PropType<(page: number) => string>, default: undefined },
    disabled: { type: Boolean, default: undefined },
    controller: { type: Object, default: undefined },
    debug: { type: Boolean, default: undefined },
    onPageChange: {
      type: Function as PropType<PaginationProps["onPageChange"]>,
      default: undefined,
    },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const partProps: Record<string, unknown> = {
        ...rest,
        page: props.page,
        defaultPage: props.defaultPage,
        pageCount: props.pageCount,
        total: props.total,
        pageSize: props.pageSize,
        siblings: props.siblings,
        boundaries: props.boundaries,
        getHref: props.getHref,
        disabled: props.disabled,
        controller: props.controller,
        debug: props.debug,
        onPageChange: props.onPageChange,
        class: props.unstyled
          ? cn(props.className, attrClass as string | undefined)
          : cn("ui-pagination", props.className, attrClass as string | undefined),
      };
      return h(UIPagination, partProps, slots);
    };
  },
});

export const PaginationContent = defineComponent({
  name: "PaginationContent",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      return h(
        UIPaginationList,
        {
          ...rest,
          class: props.unstyled
            ? cn(props.className, attrClass as string | undefined)
            : cn("ui-pagination__content", props.className, attrClass as string | undefined),
        },
        slots,
      );
    };
  },
});

export const PaginationItem = defineComponent({
  name: "PaginationItem",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      return h(
        UIPaginationItem,
        {
          ...rest,
          class: props.unstyled
            ? cn(props.className, attrClass as string | undefined)
            : cn("ui-pagination__item", props.className, attrClass as string | undefined),
        },
        slots,
      );
    };
  },
});

export interface PaginationLinkProps {
  page: number;
  /** Marks the current page and points `aria-current` at it. */
  isActive?: boolean;
  unstyled?: boolean;
  className?: string;
}

export const PaginationLink = defineComponent({
  name: "PaginationLink",
  inheritAttrs: false,
  props: {
    page: { type: Number, required: true },
    isActive: { type: Boolean, default: false },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const active = props.isActive ? { "data-active": "true", "aria-current": "page" } : {};
      const partProps: Record<string, unknown> = {
        ...rest,
        page: props.page,
        ...active,
        class: props.unstyled
          ? cn(props.className, attrClass as string | undefined)
          : cn("ui-pagination__link", props.className, attrClass as string | undefined),
      };
      // Same shape as React's default: a page link is an `<a>`, even without `getHref`.
      // The SDK picks `a`/`button` from `getHref`, so take over the element through its
      // `render` slot; an author-supplied `#render` slot still wins.
      const partSlots = slots.render
        ? slots
        : {
            ...slots,
            render: (scope: { props: Record<string, unknown>; children?: unknown }) =>
              h("a", scope.props, scope.children as never),
          };
      return h(UIPaginationLink, partProps as never, partSlots as never);
    };
  },
});

export const PaginationPrevious = defineComponent({
  name: "PaginationPrevious",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, "aria-label": ariaLabel, ...rest } = attrs;
      return h(
        UIPaginationPrevious,
        {
          ...rest,
          "aria-label": (ariaLabel as string | undefined) ?? "Previous page",
          class: props.unstyled
            ? cn(props.className, attrClass as string | undefined)
            : cn("ui-pagination__previous", props.className, attrClass as string | undefined),
        },
        slots,
      );
    };
  },
});

export const PaginationNext = defineComponent({
  name: "PaginationNext",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, "aria-label": ariaLabel, ...rest } = attrs;
      return h(
        UIPaginationNext,
        {
          ...rest,
          "aria-label": (ariaLabel as string | undefined) ?? "Next page",
          class: props.unstyled
            ? cn(props.className, attrClass as string | undefined)
            : cn("ui-pagination__next", props.className, attrClass as string | undefined),
        },
        slots,
      );
    };
  },
});

export const PaginationEllipsis = defineComponent({
  name: "PaginationEllipsis",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      return h(
        UIPaginationEllipsis,
        {
          ...rest,
          class: props.unstyled
            ? cn(props.className, attrClass as string | undefined)
            : cn("ui-pagination__ellipsis", props.className, attrClass as string | undefined),
        },
        slots,
      );
    };
  },
});
