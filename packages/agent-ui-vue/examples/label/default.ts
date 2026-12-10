import { defineComponent, h } from "vue";
import { Label } from "@danzatsu/agent-ui-vue/label";

export default defineComponent({
  name: "Example",
  setup() {
    return () => h(Label, { htmlFor: "run-name" }, { default: () => "Run name" });
  },
});
