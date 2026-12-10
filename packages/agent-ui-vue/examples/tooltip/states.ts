import { defineComponent, h } from "vue";
import { Tooltip, TooltipContent, TooltipTrigger } from "@danzatsu/agent-ui-vue/tooltip";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(Tooltip, null, {
        default: () => [
          h(TooltipTrigger, null, { default: () => "Show shortcut" }),
          h(
            TooltipContent,
            { side: "bottom", align: "start" },
            {
              default: () => "Press Command K to open the command bar",
            },
          ),
        ],
      });
  },
});
