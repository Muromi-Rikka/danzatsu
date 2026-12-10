import { defineComponent, h, type CSSProperties, type PropType } from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/aspect-ratio/aspect-ratio.css";

export interface AspectRatioProps {
  /** Width-to-height ratio; defaults to `16 / 9` and is set inline. */
  ratio?: number;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

/**
 * shadcn-shaped aspect ratio box: keeps its content at a fixed proportion.
 */
export const AspectRatio = defineComponent({
  name: "AspectRatio",
  inheritAttrs: false,
  props: {
    ratio: { type: Number, default: 16 / 9 },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, style, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-aspect-ratio", props.className, attrClass as string | undefined);
      const mergedStyle = {
        ...(style as CSSProperties | undefined),
        aspectRatio: props.ratio,
      } as CSSProperties;
      return h("div", { ...rest, style: mergedStyle, class: classValue || undefined }, slots);
    };
  },
});
