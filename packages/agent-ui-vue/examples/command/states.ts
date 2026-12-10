import { defineComponent, h } from "vue";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@danzatsu/agent-ui-vue/command";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(
        Command,
        { defaultValue: "build" },
        {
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
                      { value: "build" },
                      {
                        default: () => [
                          "Build the project",
                          h(CommandShortcut, null, { default: () => "⌘B" }),
                        ],
                      },
                    ),
                    h(
                      CommandItem,
                      { value: "deploy", disabled: true },
                      {
                        default: () => [
                          "Deploy to production",
                          h(CommandShortcut, null, { default: () => "⌘D" }),
                        ],
                      },
                    ),
                  ],
                }),
                h(CommandSeparator),
                h(CommandGroup, null, {
                  default: () => [
                    h(CommandItem, { value: "history" }, { default: () => "Show command history" }),
                  ],
                }),
              ],
            }),
          ],
        },
      );
  },
});
