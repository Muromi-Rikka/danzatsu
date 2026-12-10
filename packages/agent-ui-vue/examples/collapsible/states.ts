import { defineComponent, h } from "vue";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@danzatsu/agent-ui-vue/collapsible";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(
        Collapsible,
        { defaultOpen: true },
        {
          default: () => [
            h(CollapsibleTrigger, null, { default: () => "Show run details" }),
            h(CollapsibleContent, null, {
              default: () => "Fourteen tool calls, one approval and a cached prompt of 82 percent.",
            }),
          ],
        },
      );
  },
});
