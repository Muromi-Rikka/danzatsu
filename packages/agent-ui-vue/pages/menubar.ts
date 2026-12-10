import { defineComponent, h } from "vue";
import {
  Menubar,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarSeparator,
  MenubarShortcut,
  MenubarTrigger,
} from "@danzatsu/agent-ui-vue/menubar";

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "16px", width: "100%", maxWidth: "460px" } }, [
        h(
          "div",
          {
            style: {
              border: "1px solid var(--dz-border, rgba(0, 0, 0, 0.12))",
              borderRadius: "12px",
              overflow: "hidden",
            },
          },
          [
            h(Menubar, null, {
              default: () => [
                h(MenubarMenu, null, {
                  default: () => [
                    h(MenubarTrigger, null, { default: () => "File" }),
                    h(MenubarContent, null, {
                      default: () => [
                        h(MenubarItem, null, {
                          default: () => [
                            "New run",
                            h(MenubarShortcut, null, { default: () => "⌘N" }),
                          ],
                        }),
                        h(MenubarItem, null, {
                          default: () => [
                            "Open…",
                            h(MenubarShortcut, null, { default: () => "⌘O" }),
                          ],
                        }),
                        h(MenubarSeparator),
                        h(MenubarItem, null, { default: () => "Export trace" }),
                      ],
                    }),
                  ],
                }),
                h(MenubarMenu, null, {
                  default: () => [
                    h(MenubarTrigger, null, { default: () => "Edit" }),
                    h(MenubarContent, null, {
                      default: () => [
                        h(MenubarItem, null, {
                          default: () => [
                            "Undo",
                            h(MenubarShortcut, null, { default: () => "⌘Z" }),
                          ],
                        }),
                        h(MenubarItem, null, {
                          default: () => [
                            "Redo",
                            h(MenubarShortcut, null, { default: () => "⇧⌘Z" }),
                          ],
                        }),
                      ],
                    }),
                  ],
                }),
                h(MenubarMenu, null, {
                  default: () => [
                    h(MenubarTrigger, null, { default: () => "View" }),
                    h(MenubarContent, null, {
                      default: () => [
                        h(MenubarItem, null, { default: () => "Show sidebar" }),
                        h(MenubarItem, null, { default: () => "Show timeline" }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
            h("div", { style: { padding: "20px", display: "grid", gap: "8px" } }, [
              h("div", { style: { fontSize: "15px", fontWeight: 600 } }, "Checkout agent"),
              h(
                "div",
                { style: { fontSize: "13px", opacity: 0.6 } },
                "Pick a menu to run a command against the open trace.",
              ),
            ]),
          ],
        ),
      ]);
  },
});
