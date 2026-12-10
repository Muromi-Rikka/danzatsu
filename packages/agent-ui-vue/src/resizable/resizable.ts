import { defineComponent, h, type PropType } from "vue";
import {
  Resizable as UIResizable,
  ResizableHandle as UIResizableHandle,
  ResizablePanel as UIResizablePanel,
} from "@ui-sdk/vue/resizable";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/resizable/resizable.css";

export type ResizableDirection = "horizontal" | "vertical";

export interface ResizablePanelGroupProps {
  /** Direction the panels are laid out in; rendered as `data-orientation`. */
  direction?: ResizableDirection;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export interface ResizablePanelProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export interface ResizableHandleProps {
  /** Shows the centered grip that shadcn draws on the handle. */
  withHandle?: boolean;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

/**
 * shadcn-shaped resizable panel group on the ui-sdk resizable behavior:
 * pointer drags, arrow-key resizing, collapse and layout callbacks all come
 * from `@ui-sdk/vue`.
 */
export const ResizablePanelGroup = defineComponent({
  name: "ResizablePanelGroup",
  inheritAttrs: false,
  props: {
    direction: { type: String as PropType<ResizableDirection>, default: "horizontal" },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      return h(
        UIResizable,
        {
          ...rest,
          orientation: props.direction,
          class: props.unstyled
            ? cn(props.className, attrClass as string | undefined)
            : cn("ui-resizable", props.className, attrClass as string | undefined),
        },
        slots,
      );
    };
  },
});

export const ResizablePanel = defineComponent({
  name: "ResizablePanel",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      return h(
        UIResizablePanel,
        {
          ...rest,
          class: props.unstyled
            ? cn(props.className, attrClass as string | undefined)
            : cn("ui-resizable__panel", props.className, attrClass as string | undefined),
        },
        slots,
      );
    };
  },
});

export const ResizableHandle = defineComponent({
  name: "ResizableHandle",
  inheritAttrs: false,
  props: {
    withHandle: { type: Boolean, default: false },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const grip = props.withHandle
        ? h("div", { class: "ui-resizable__grip", "aria-hidden": "true" }, [
            h(
              "svg",
              {
                viewBox: "0 0 10 10",
                fill: "none",
                stroke: "currentColor",
                "stroke-width": "1.5",
              },
              [h("path", { d: "M3 2v6M7 2v6" })],
            ),
          ])
        : null;
      return h(
        UIResizableHandle,
        {
          ...rest,
          class: props.unstyled
            ? cn(props.className, attrClass as string | undefined)
            : cn("ui-resizable__handle", props.className, attrClass as string | undefined),
        },
        { default: () => [grip, slots.default?.()] },
      );
    };
  },
});
