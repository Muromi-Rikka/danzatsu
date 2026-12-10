import { defineComponent, h, type PropType } from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/card/card.css";

export type CardSize = "default" | "sm";

interface CardPartProps {
  unstyled?: boolean;
  className?: string;
}

export interface CardProps extends CardPartProps {
  /** Control spacing density; rendered as `data-size`. */
  size?: CardSize;
}

const partProps = {
  unstyled: { type: Boolean, default: false },
  className: { type: String, default: undefined },
};

function definePart(name: string, base: string) {
  return defineComponent({
    name,
    inheritAttrs: false,
    props: partProps,
    setup(props, { slots, attrs }) {
      return () => {
        const { class: attrClass, ...rest } = attrs;
        const classValue = props.unstyled
          ? cn(props.className, attrClass as string | undefined)
          : cn(base, props.className, attrClass as string | undefined);
        return h("div", { ...rest, class: classValue || undefined }, slots);
      };
    },
  });
}

/**
 * shadcn-shaped card: a bordered surface that groups related content.
 */
export const Card = defineComponent({
  name: "Card",
  inheritAttrs: false,
  props: {
    size: { type: String as PropType<CardSize>, default: "default" },
    ...partProps,
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-card", props.className, attrClass as string | undefined);
      return h(
        "div",
        {
          ...rest,
          "data-size": props.unstyled ? undefined : props.size,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export const CardHeader = definePart("CardHeader", "ui-card__header");
export const CardTitle = definePart("CardTitle", "ui-card__title");
export const CardDescription = definePart("CardDescription", "ui-card__description");
export const CardAction = definePart("CardAction", "ui-card__action");
export const CardContent = definePart("CardContent", "ui-card__content");
export const CardFooter = definePart("CardFooter", "ui-card__footer");
