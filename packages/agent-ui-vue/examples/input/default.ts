import { defineComponent, h } from "vue";
import { Input } from "@danzatsu/agent-ui-vue/input";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(Input, {
        "aria-label": "Search runs",
        placeholder: "Search runs by name or agent",
        style: { maxWidth: "320px" },
      });
  },
});
