import { defineComponent, h, type PropType } from "vue";
import { Separator as UISeparator } from "@ui-sdk/vue/separator";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/separator/separator.css";

export interface SeparatorProps {
  /** Which way the line runs; passed to the ui-sdk separator. */
  orientation?: "horizontal" | "vertical";
  /** Hides the separator from assistive technology when it is only visual. */
  decorative?: boolean;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

/**
 * shadcn-shaped separator on the ui-sdk separator behavior, which announces
 * the orientation and leaves the line out of the tab order.
 */
export const Separator = defineComponent({
  name: "Separator",
  inheritAttrs: false,
  props: {
    orientation: { type: String as PropType<"horizontal" | "vertical">, default: undefined },
    decorative: { type: Boolean, default: true },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-separator", props.className, attrClass as string | undefined);
      return h(
        UISeparator,
        {
          ...rest,
          orientation: props.orientation,
          decorative: props.decorative,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});
