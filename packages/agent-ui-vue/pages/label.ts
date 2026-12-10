import { defineComponent, h } from "vue";
import { Label } from "@danzatsu/agent-ui-vue/label";

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "14px", width: "100%", maxWidth: "420px" } }, [
        h(Label, { htmlFor: "run-name" }, { default: () => "Run name" }),
        h(Label, { htmlFor: "run-agent" }, { default: () => "Agent" }),
        h(Label, { htmlFor: "run-scope" }, { default: () => "Scope (required)" }),
        h(Label, { "aria-disabled": "true" }, { default: () => "Archived project" }),
      ]);
  },
});
