import { defineComponent, h } from "vue";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@danzatsu/agent-ui-vue/command";

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h("div", { style: { width: "100%", maxWidth: "440px" } }, [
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
                      { value: "test" },
                      {
                        default: () => [
                          "Run the test suite",
                          h(CommandShortcut, null, { default: () => "⌘T" }),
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
                    h(CommandItem, { value: "clear" }, { default: () => "Clear the run cache" }),
                  ],
                }),
                h(CommandEmpty, null, { default: () => "No commands found." }),
              ],
            }),
          ],
        }),
      ]);
  },
});
