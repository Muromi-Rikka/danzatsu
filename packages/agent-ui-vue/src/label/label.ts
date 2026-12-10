import { defineComponent, h, type PropType } from "vue";
import { Label as UILabel } from "@ui-sdk/vue/label";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/label/label.css";

export interface LabelProps {
  htmlFor?: string;
  debug?: boolean;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

/**
 * shadcn-shaped label on the ui-sdk label behavior, which names any control
 * by `htmlFor` or wrapping.
 */
export const Label = defineComponent({
  name: "Label",
  inheritAttrs: false,
  props: {
    htmlFor: { type: String, default: undefined },
    debug: { type: Boolean, default: false },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-label", props.className, attrClass as string | undefined);
      return h(
        UILabel,
        {
          ...rest,
          for: props.htmlFor,
          debug: props.debug || undefined,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});
