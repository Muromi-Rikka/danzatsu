import { defineComponent, h } from "vue";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHandle,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@danzatsu/agent-ui-vue/drawer";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(
        Drawer,
        { side: "left" },
        {
          default: () => [
            h(DrawerTrigger, null, { default: () => "Open run details" }),
            h(
              DrawerContent,
              { side: "left" },
              {
                default: () => [
                  h(DrawerHandle, { "aria-label": "Resize drawer" }),
                  h(DrawerHeader, null, {
                    default: () => [
                      h(DrawerTitle, null, { default: () => "Run details" }),
                      h(DrawerDescription, null, {
                        default: () => "Drag the handle to widen this panel.",
                      }),
                    ],
                  }),
                  h(DrawerFooter, null, {
                    default: () => [h(DrawerClose, null, { default: () => "Close" })],
                  }),
                ],
              },
            ),
          ],
        },
      );
  },
});
