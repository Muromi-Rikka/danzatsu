import { defineComponent, h } from "vue";
import { Checkbox } from "@danzatsu/agent-ui-vue/checkbox";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "10px", width: "320px" } }, [
        h("div", { style: { display: "flex", alignItems: "center", gap: "10px" } }, [
          h(Checkbox, {
            checked: "indeterminate",
            "aria-label": "Select all tasks in this run",
          }),
          h("span", null, "Select all tasks in this run"),
        ]),
        h("div", { style: { display: "flex", alignItems: "center", gap: "10px" } }, [
          h(Checkbox, {
            defaultChecked: true,
            disabled: true,
            "aria-label": "Locked by workspace policy",
          }),
          h("span", null, "Locked by workspace policy"),
        ]),
        h("div", { style: { display: "flex", alignItems: "center", gap: "10px" } }, [
          h(Checkbox, { disabled: true, "aria-label": "Available on Enterprise only" }),
          h("span", null, "Available on Enterprise only"),
        ]),
      ]);
  },
});
