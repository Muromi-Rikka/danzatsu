import { defineComponent, h } from "vue";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@danzatsu/agent-ui-vue/context-menu";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(ContextMenu, null, {
        default: () => [
          h(ContextMenuTrigger, null, {
            default: () =>
              h(
                "div",
                {
                  style: {
                    border: "1px dashed rgba(0, 0, 0, 0.24)",
                    borderRadius: "8px",
                    padding: "18px 20px",
                  },
                },
                "Right-click this area",
              ),
          }),
          h(ContextMenuContent, null, {
            default: () => [
              h(ContextMenuLabel, null, { default: () => "trace.json" }),
              h(ContextMenuItem, null, { default: () => "Open" }),
              h(ContextMenuItem, null, { default: () => "Copy path" }),
              h(ContextMenuSeparator),
              h(ContextMenuItem, null, { default: () => "Reveal in folder" }),
            ],
          }),
        ],
      });
  },
});
