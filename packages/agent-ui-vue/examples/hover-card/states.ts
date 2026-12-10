import { defineComponent, h } from "vue";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@danzatsu/agent-ui-vue/hover-card";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(HoverCard, null, {
        default: () => [
          h(HoverCardTrigger, null, { default: () => "@sam" }),
          h(
            HoverCardContent,
            { side: "left", align: "end" },
            {
              default: () => [
                h("strong", null, "Sam Ito"),
                h(
                  "p",
                  { style: { margin: "4px 0 0", opacity: 0.7 } },
                  "Maintains the checkout agent and its handoff rules.",
                ),
              ],
            },
          ),
        ],
      });
  },
});
