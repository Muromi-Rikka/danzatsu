import { defineComponent, h } from "vue";
import { Tooltip, TooltipContent, TooltipTrigger } from "@danzatsu/agent-ui-vue/tooltip";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(Tooltip, null, {
        default: () => [
          h(TooltipTrigger, null, { default: () => "Hover me" }),
          h(TooltipContent, null, { default: () => "Saved two minutes ago" }),
        ],
      });
  },
});
