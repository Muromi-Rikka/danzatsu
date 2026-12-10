import { defineComponent, h, type PropType } from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/badge/badge.css";

export type BadgeVariant = "default" | "secondary" | "destructive" | "outline" | "ghost" | "link";

export interface BadgeProps {
  /** Visual treatment; rendered as `data-variant` for the stylesheet. */
  variant?: BadgeVariant;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

/**
 * shadcn-shaped badge: a compact label for status, counts and categories.
 */
export const Badge = defineComponent({
  name: "Badge",
  inheritAttrs: false,
  props: {
    variant: { type: String as PropType<BadgeVariant>, default: "default" },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-badge", props.className, attrClass as string | undefined);
      return h(
        "span",
        {
          ...rest,
          "data-variant": props.unstyled ? undefined : props.variant,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});
