import { defineComponent, h, shallowRef } from "vue";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@danzatsu/agent-ui-vue/dropdown-menu";

export default defineComponent({
  name: "Example",
  setup() {
    const hideDone = shallowRef(true);
    return () =>
      h(DropdownMenu, null, {
        default: () => [
          h(DropdownMenuTrigger, null, { default: () => "View options" }),
          h(DropdownMenuContent, null, {
            default: () => [
              h(DropdownMenuLabel, { inset: true }, { default: () => "Run list" }),
              h(
                DropdownMenuCheckboxItem,
                {
                  value: "hide-done",
                  checked: hideDone.value,
                  onCheckedChange: (checked: boolean) => {
                    hideDone.value = checked;
                  },
                },
                { default: () => "Hide completed runs" },
              ),
              h(DropdownMenuSeparator),
              h(
                DropdownMenuItem,
                { variant: "destructive" },
                {
                  default: () => [
                    "Delete all runs",
                    h(DropdownMenuShortcut, null, { default: () => "⌘⌫" }),
                  ],
                },
              ),
            ],
          }),
        ],
      });
  },
});
