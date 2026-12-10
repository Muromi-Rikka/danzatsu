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
          h(PopoverTrigger, null, { default: () => "Show details" }),
          h(PopoverContent, null, {
            default: () =>
              h(PopoverHeader, null, {
                default: () => [
                  h(PopoverTitle, null, { default: () => "Run 142" }),
                  h(PopoverDescription, null, {
                    default: () => "Started 4 minutes ago by Mira.",
                  }),
                ],
              }),
          }),
        ],
      });
  },
});
