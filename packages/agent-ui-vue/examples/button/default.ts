import { defineComponent, h } from "vue";
import { Button } from "@danzatsu/agent-ui-vue/button";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(
        "div",
        { style: { display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" } },
        [
          h(Button, null, { default: () => "Run the task" }),
          h(Button, { variant: "outline" }, { default: () => "Review changes" }),
          h(Button, { variant: "ghost" }, { default: () => "Cancel" }),
        ],
      );
  },
});
