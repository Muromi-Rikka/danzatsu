import { defineComponent, h, type PropType, type Slots } from "vue";
import {
  ScrollArea as UIScrollArea,
  ScrollAreaContent as UIScrollAreaContent,
  ScrollAreaScrollbar as UIScrollAreaScrollbar,
  ScrollAreaThumb as UIScrollAreaThumb,
  ScrollAreaViewport as UIScrollAreaViewport,
} from "@ui-sdk/vue/scroll-area";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/scroll-area/scroll-area.css";

export type ScrollBarOrientation = "vertical" | "horizontal";

export interface ScrollAreaProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export interface ScrollBarProps {
  /** Axis the scrollbar scrolls; rendered as `data-orientation`. */
  orientation?: ScrollBarOrientation;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

/**
 * shadcn-shaped scroll area: the root, viewport and content come from
 * `@ui-sdk/vue`, which keeps native wheel, touch, keyboard and find-in-page
 * scrolling and adds the overflow state attributes the stylesheet reads.
 */
export const ScrollArea = defineComponent({
  name: "ScrollArea",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const unstyled = props.unstyled;
      return h(
        UIScrollArea,
        {
          ...rest,
          class: unstyled
            ? cn(props.className, attrClass as string | undefined)
            : cn("ui-scroll-area", props.className, attrClass as string | undefined),
        },
        {
          default: () => [
            h(
              UIScrollAreaViewport,
              { class: unstyled ? undefined : "ui-scroll-area__viewport" },
              {
                default: () =>
                  h(
                    UIScrollAreaContent,
                    { class: unstyled ? undefined : "ui-scroll-area__content" },
                    slots as Slots,
                  ),
              },
            ),
            h(ScrollBar, { unstyled }),
          ],
        },
      );
    };
  },
});

export const ScrollBar = defineComponent({
  name: "ScrollBar",
  inheritAttrs: false,
  props: {
    orientation: { type: String as PropType<ScrollBarOrientation>, default: "vertical" },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      return h(
        UIScrollAreaScrollbar,
        {
          ...rest,
          orientation: props.orientation,
          class: props.unstyled
            ? cn(props.className, attrClass as string | undefined)
            : cn("ui-scroll-area__scrollbar", props.className, attrClass as string | undefined),
        },
        {
          default: () => [
            h(UIScrollAreaThumb, {
              class: props.unstyled ? undefined : "ui-scroll-area__thumb",
            }),
            slots.default?.(),
          ],
        },
      );
    };
  },
});
