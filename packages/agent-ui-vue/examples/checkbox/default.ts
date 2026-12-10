import { defineComponent, h } from "vue";
import { Checkbox } from "@danzatsu/agent-ui-vue/checkbox";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "10px", width: "320px" } }, [
        h("div", { style: { display: "flex", alignItems: "center", gap: "10px" } }, [
          h(Checkbox, { defaultChecked: true, "aria-label": "Stream tokens as they arrive" }),
          h("span", null, "Stream tokens as they arrive"),
        ]),
        h("div", { style: { display: "flex", alignItems: "center", gap: "10px" } }, [
          h(Checkbox, { "aria-label": "Ask before running a tool" }),
          h("span", null, "Ask before running a tool"),
        ]),
      ]);
  },
});
