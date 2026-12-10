import { defineComponent, h } from "vue";
import { Button } from "@danzatsu/agent-ui-vue/button";

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "20px" } }, [
        h(
          "div",
          { style: { display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" } },
          [
            h(Button, null, { default: () => "Run the task" }),
            h(Button, { variant: "secondary" }, { default: () => "Queue" }),
            h(Button, { variant: "outline" }, { default: () => "Review changes" }),
            h(Button, { variant: "ghost" }, { default: () => "Cancel" }),
            h(Button, { variant: "link" }, { default: () => "Open the log" }),
            h(Button, { variant: "destructive" }, { default: () => "Delete run" }),
          ],
        ),
        h(
          "div",
          { style: { display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" } },
          [
            h(Button, { size: "xs" }, { default: () => "Extra small" }),
            h(Button, { size: "sm" }, { default: () => "Small" }),
            h(Button, null, { default: () => "Default" }),
            h(Button, { size: "lg" }, { default: () => "Large" }),
            h(Button, { size: "icon", "aria-label": "Add a run" }, { default: () => "+" }),
            h(
              Button,
              { size: "icon-sm", variant: "outline", "aria-label": "Settings" },
              { default: () => "⚙" },
            ),
          ],
        ),
      ]);
  },
});
