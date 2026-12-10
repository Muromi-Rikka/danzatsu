import { defineComponent, h } from "vue";
import { Badge } from "@danzatsu/agent-ui-vue/badge";

export default defineComponent({
  name: "Example",
  setup() {
    return () => h(Badge, null, { default: () => "3 waiting" });
  },
});
