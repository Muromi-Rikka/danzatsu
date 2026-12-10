import { defineComponent, h, shallowRef } from "vue";
import {
  Menubar,
  MenubarCheckboxItem,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarSeparator,
  MenubarTrigger,
} from "@danzatsu/agent-ui-vue/menubar";

export default defineComponent({
  name: "Example",
  setup() {
    const showSidebar = shallowRef(true);
    return () =>
      h(Menubar, null, {
        default: () =>
          h(MenubarMenu, null, {
            default: () => [
              h(MenubarTrigger, null, { default: () => "View" }),
              h(MenubarContent, null, {
                default: () => [
                  h(
                    MenubarCheckboxItem,
                    {
                      value: "sidebar",
                      checked: showSidebar.value,
                      onCheckedChange: (checked: boolean) => {
                        showSidebar.value = checked;
                      },
                    },
                    { default: () => "Show sidebar" },
                  ),
                  h(MenubarSeparator),
                  h(
                    MenubarItem,
                    { variant: "destructive" },
                    {
                      default: () => "Reset layout",
                    },
                  ),
                ],
              }),
            ],
          }),
      });
  },
});
