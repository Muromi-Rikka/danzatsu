import { defineComponent, h, shallowRef } from "vue";
import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@danzatsu/agent-ui-vue/context-menu";

export default defineComponent({
  name: "Example",
  setup() {
    const showGrid = shallowRef(false);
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
                "Right-click for canvas options",
              ),
          }),
          h(ContextMenuContent, null, {
            default: () => [
              h(ContextMenuLabel, { inset: true }, { default: () => "Canvas" }),
              h(
                ContextMenuCheckboxItem,
                {
                  value: "grid",
                  checked: showGrid.value,
                  onCheckedChange: (checked: boolean) => {
                    showGrid.value = checked;
                  },
                },
                { default: () => "Show grid" },
              ),
              h(ContextMenuSeparator),
              h(ContextMenuItem, { variant: "destructive" }, { default: () => "Clear canvas" }),
            ],
          }),
        ],
      });
  },
});
