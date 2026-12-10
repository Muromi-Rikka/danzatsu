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
  name: "Example",
  setup() {
    return () =>
      h(Menubar, null, {
        default: () => [
          h(MenubarMenu, null, {
            default: () => [
              h(MenubarTrigger, null, { default: () => "File" }),
              h(MenubarContent, null, {
                default: () => [
                  h(MenubarItem, null, {
                    default: () => ["New run", h(MenubarShortcut, null, { default: () => "⌘N" })],
                  }),
                  h(MenubarItem, null, { default: () => "Open…" }),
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
                  h(MenubarItem, null, { default: () => "Undo" }),
                  h(MenubarItem, null, { default: () => "Redo" }),
                ],
              }),
            ],
          }),
        ],
      });
  },
});
