import { defineComponent, h, type PropType } from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/breadcrumb/breadcrumb.css";

export interface BreadcrumbProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

interface BreadcrumbPartProps {
  unstyled?: boolean;
  className?: string;
}

/**
 * shadcn-shaped breadcrumb: the trail of pages that leads to the current one.
 */
export const Breadcrumb = defineComponent({
  name: "Breadcrumb",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      return h(
        "nav",
        {
          "aria-label": "breadcrumb",
          ...rest,
          class: props.unstyled
            ? cn(props.className, attrClass as string | undefined)
            : cn("ui-breadcrumb", props.className, attrClass as string | undefined),
        },
        slots.default?.(),
      );
    };
  },
});

export const BreadcrumbList = defineComponent({
  name: "BreadcrumbList",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      return h(
        "ol",
        {
          ...rest,
          class: props.unstyled
            ? cn(props.className, attrClass as string | undefined)
            : cn("ui-breadcrumb__list", props.className, attrClass as string | undefined),
        },
        slots.default?.(),
      );
    };
  },
});

export const BreadcrumbItem = defineComponent({
  name: "BreadcrumbItem",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      return h(
        "li",
        {
          ...rest,
          class: props.unstyled
            ? cn(props.className, attrClass as string | undefined)
            : cn("ui-breadcrumb__item", props.className, attrClass as string | undefined),
        },
        slots.default?.(),
      );
    };
  },
});

export const BreadcrumbLink = defineComponent({
  name: "BreadcrumbLink",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      return h(
        "a",
        {
          ...rest,
          class: props.unstyled
            ? cn(props.className, attrClass as string | undefined)
            : cn("ui-breadcrumb__link", props.className, attrClass as string | undefined),
        },
        slots.default?.(),
      );
    };
  },
});

export const BreadcrumbPage = defineComponent({
  name: "BreadcrumbPage",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      return h(
        "span",
        {
          "aria-disabled": "true",
          "aria-current": "page",
          ...rest,
          class: props.unstyled
            ? cn(props.className, attrClass as string | undefined)
            : cn("ui-breadcrumb__page", props.className, attrClass as string | undefined),
        },
        slots.default?.(),
      );
    };
  },
});

export const BreadcrumbSeparator = defineComponent({
  name: "BreadcrumbSeparator",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      return h(
        "li",
        {
          role: "presentation",
          "aria-hidden": "true",
          ...rest,
          class: props.unstyled
            ? cn(props.className, attrClass as string | undefined)
            : cn("ui-breadcrumb__separator", props.className, attrClass as string | undefined),
        },
        slots.default?.() ?? [
          h(
            "svg",
            {
              viewBox: "0 0 24 24",
              fill: "none",
              stroke: "currentColor",
              "stroke-width": "2",
              "aria-hidden": "true",
            },
            [h("path", { d: "M9 18l6-6-6-6" })],
          ),
        ],
      );
    };
  },
});

export const BreadcrumbEllipsis = defineComponent({
  name: "BreadcrumbEllipsis",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      return h(
        "span",
        {
          role: "presentation",
          "aria-hidden": "true",
          ...rest,
          class: props.unstyled
            ? cn(props.className, attrClass as string | undefined)
            : cn("ui-breadcrumb__ellipsis", props.className, attrClass as string | undefined),
        },
        slots.default?.() ?? "…",
      );
    };
  },
});
