import { defineComponent, h } from "vue";
import { Switch } from "@danzatsu/agent-ui-vue/switch";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "12px", width: "320px" } }, [
        h(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
            },
          },
          [
            h("span", null, "Notify me when a run finishes"),
            h(Switch, {
              defaultChecked: true,
              "aria-label": "Notify me when a run finishes",
            }),
          ],
        ),
        h(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
            },
          },
          [
            h("span", null, "Stream intermediate output"),
            h(Switch, { "aria-label": "Stream intermediate output" }),
          ],
        ),
      ]);
  },
});
