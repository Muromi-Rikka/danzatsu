import { defineComponent, h } from "vue";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@danzatsu/agent-ui-vue/popover";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(Popover, null, {
        default: () => [
          h(PopoverTrigger, null, { default: () => "Show portal popover" }),
          h(
            PopoverContent,
            { inline: false },
            {
              default: () =>
                h(PopoverHeader, null, {
                  default: () => [
                    h(PopoverTitle, null, { default: () => "Queue status" }),
                    h(PopoverDescription, null, {
                      default: () => "Three runs are waiting and one is in progress.",
                    }),
                  ],
                }),
            },
          ),
        ],
      });
  },
});
