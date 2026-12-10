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
          h(Button, { size: "xs" }, { default: () => "Extra small" }),
          h(Button, { size: "sm" }, { default: () => "Small" }),
          h(Button, { size: "lg" }, { default: () => "Large" }),
          h(Button, { variant: "destructive" }, { default: () => "Delete run" }),
          h(Button, { variant: "secondary", disabled: true }, { default: () => "Disabled" }),
          h(
            Button,
            { variant: "outline", size: "icon", "aria-label": "Add a run" },
            { default: () => "+" },
          ),
        ],
      );
  },
});
