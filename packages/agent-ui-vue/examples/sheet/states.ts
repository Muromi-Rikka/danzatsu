import { defineComponent, h } from "vue";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@danzatsu/agent-ui-vue/sheet";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(
        Sheet,
        { side: "left" },
        {
          default: () => [
            h(SheetTrigger, null, { default: () => "Open navigation" }),
            h(
              SheetContent,
              { side: "left" },
              {
                default: () => [
                  h(SheetHeader, null, {
                    default: () => [
                      h(SheetTitle, null, { default: () => "Navigation" }),
                      h(SheetDescription, null, {
                        default: () => "Jump to a recent project or run.",
                      }),
                    ],
                  }),
                  h(SheetFooter, null, {
                    default: () => h(SheetClose, null, { default: () => "Close" }),
                  }),
                ],
              },
            ),
          ],
        },
      );
  },
});
