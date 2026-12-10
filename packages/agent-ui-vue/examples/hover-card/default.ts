import { defineComponent, h } from "vue";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@danzatsu/agent-ui-vue/hover-card";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(HoverCard, null, {
        default: () => [
          h(HoverCardTrigger, null, { default: () => "@mira" }),
          h(HoverCardContent, null, {
            default: () => [
              h("strong", null, "Mira Chen"),
              h(
                "p",
                { style: { margin: "4px 0 0", opacity: 0.7 } },
                "Reviewing agent runs for the platform team.",
              ),
            ],
          }),
        ],
      });
  },
});
