import { defineComponent, h } from "vue";
import { Input } from "@danzatsu/agent-ui-vue/input";

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "12px", width: "100%", maxWidth: "420px" } }, [
        h(Input, { "aria-label": "Search runs", placeholder: "Search runs by name or agent" }),
        h(Input, { "aria-label": "Search models", placeholder: "Search models" }),
      ]);
  },
});
