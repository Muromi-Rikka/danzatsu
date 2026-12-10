import { defineComponent, h } from "vue";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@danzatsu/agent-ui-vue/dropdown-menu";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(DropdownMenu, null, {
        default: () => [
          h(DropdownMenuTrigger, null, { default: () => "Actions" }),
          h(DropdownMenuContent, null, {
            default: () => [
              h(DropdownMenuLabel, null, { default: () => "Run 142" }),
              h(DropdownMenuGroup, null, {
                default: () => [
                  h(DropdownMenuItem, null, {
                    default: () => ["Rerun", h(DropdownMenuShortcut, null, { default: () => "R" })],
                  }),
                  h(DropdownMenuItem, null, { default: () => "Copy run ID" }),
                  h(DropdownMenuItem, null, { default: () => "Open trace" }),
                ],
              }),
              h(DropdownMenuSeparator),
              h(DropdownMenuItem, null, { default: () => "Archive" }),
            ],
          }),
        ],
      });
  },
});
