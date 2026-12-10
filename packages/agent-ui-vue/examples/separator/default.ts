import { defineComponent, h } from "vue";
import { Separator } from "@danzatsu/agent-ui-vue/separator";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "12px", width: "240px" } }, [
        h("span", null, "Summary"),
        h(Separator),
        h("span", null, "Details"),
      ]);
  },
});
