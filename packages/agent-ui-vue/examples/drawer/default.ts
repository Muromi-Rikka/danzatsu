import { defineComponent, h } from "vue";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@danzatsu/agent-ui-vue/drawer";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(Drawer, null, {
        default: () => [
          h(DrawerTrigger, null, { default: () => "Open drawer" }),
          h(DrawerContent, null, {
            default: () => [
              h(DrawerHeader, null, {
                default: () => [
                  h(DrawerTitle, null, { default: () => "Recent runs" }),
                  h(DrawerDescription, null, {
                    default: () => "Swipe or drag the sheet to browse earlier runs.",
                  }),
                ],
              }),
              h(DrawerFooter, null, {
                default: () => [h(DrawerClose, null, { default: () => "Close" })],
              }),
            ],
          }),
        ],
      });
  },
});
