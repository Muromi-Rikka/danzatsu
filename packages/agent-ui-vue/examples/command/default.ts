import { defineComponent, h } from "vue";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@danzatsu/agent-ui-vue/command";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(Command, null, {
        default: () => [
          h(CommandInput, {
            "aria-label": "Command search",
            placeholder: "Type a command or search",
          }),
          h(CommandList, null, {
            default: () => [
              h(CommandGroup, null, {
                default: () => [
                  h(
                    CommandItem,
                    { value: "install" },
                    {
                      default: () => [
                        "Install dependencies",
                        h(CommandShortcut, null, { default: () => "⌘I" }),
                      ],
                    },
                  ),
                  h(
                    CommandItem,
                    { value: "build" },
                    {
                      default: () => [
                        "Build the project",
                        h(CommandShortcut, null, { default: () => "⌘B" }),
                      ],
                    },
                  ),
                ],
              }),
              h(CommandEmpty, null, { default: () => "No commands found." }),
            ],
          }),
        ],
      });
  },
});
