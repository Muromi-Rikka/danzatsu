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
      h(Sheet, null, {
        default: () => [
          h(SheetTrigger, null, { default: () => "Open settings" }),
          h(SheetContent, null, {
            default: () => [
              h(SheetHeader, null, {
                default: () => [
                  h(SheetTitle, null, { default: () => "Workspace settings" }),
                  h(SheetDescription, null, {
                    default: () => "Choose how this workspace behaves for the team.",
                  }),
                ],
              }),
              h(SheetFooter, null, {
                default: () => h(SheetClose, null, { default: () => "Done" }),
              }),
            ],
          }),
        ],
      });
  },
});
