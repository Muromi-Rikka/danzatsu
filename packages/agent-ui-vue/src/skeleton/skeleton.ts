import { defineComponent, h } from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/skeleton/skeleton.css";

export interface SkeletonProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

/**
 * shadcn-shaped loading placeholder: a pulsing block, hidden from assistive
 * technology while it has no content of its own.
 */
export const Skeleton = defineComponent({
  name: "Skeleton",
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
        : cn("ui-skeleton", props.className, attrClass as string | undefined);
      const ariaHidden = rest["aria-hidden"] ?? (slots.default ? undefined : true);
      return h(
        "div",
        {
          ...rest,
          "aria-hidden": ariaHidden,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});
