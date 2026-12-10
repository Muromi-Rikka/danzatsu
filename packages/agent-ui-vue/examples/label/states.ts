import { defineComponent, h } from "vue";
import { Label } from "@danzatsu/agent-ui-vue/label";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "8px", maxWidth: "320px" } }, [
        h(Label, { htmlFor: "work-email" }, { default: () => "Work email (required)" }),
        h(Label, { htmlFor: "team-name" }, { default: () => "Team" }),
        h(Label, { "aria-disabled": "true" }, { default: () => "Archived project" }),
      ]);
  },
});
