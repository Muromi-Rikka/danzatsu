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
  name: "DzPage",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "16px", width: "100%", maxWidth: "460px" } }, [
        h("div", { style: { fontSize: "15px", fontWeight: 600 } }, "Canvas files"),
        h("div", { style: { display: "grid", gap: "10px" } }, [
          h(ContextMenu, null, {
            default: () => [
              h(ContextMenuTrigger, null, {
                default: () =>
                  h(
                    "div",
                    {
                      style: {
                        border: "1px solid rgba(0, 0, 0, 0.12)",
                        borderRadius: "10px",
                        padding: "12px 14px",
                        display: "flex",
                        justifyContent: "space-between",
                      },
                    },
                    [
                      h("span", { style: { fontSize: "14px" } }, "trace.json"),
                      h("span", { style: { fontSize: "13px", opacity: 0.6 } }, "18 KB"),
                    ],
                  ),
              }),
              h(ContextMenuContent, null, {
                default: () => [
                  h(ContextMenuLabel, null, { default: () => "trace.json" }),
                  h(ContextMenuItem, null, { default: () => "Open" }),
                  h(ContextMenuItem, null, { default: () => "Copy path" }),
                  h(ContextMenuItem, null, { default: () => "Duplicate" }),
                  h(ContextMenuSeparator),
                  h(
                    ContextMenuItem,
                    { variant: "destructive" },
                    {
                      default: () => "Delete file",
                    },
                  ),
                ],
              }),
            ],
          }),
          h(
            "div",
            {
              style: {
                border: "1px dashed rgba(0, 0, 0, 0.2)",
                borderRadius: "10px",
                padding: "18px 14px",
                fontSize: "13px",
                opacity: 0.6,
              },
            },
            "Right-click a file for its actions.",
          ),
        ]),
      ]);
  },
});
