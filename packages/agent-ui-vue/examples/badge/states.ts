import { defineComponent, h } from "vue";
import { Badge } from "@danzatsu/agent-ui-vue/badge";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px" } }, [
        h(Badge, null, { default: () => "Default" }),
        h(Badge, { variant: "secondary" }, { default: () => "Secondary" }),
        h(Badge, { variant: "destructive" }, { default: () => "Failed" }),
        h(Badge, { variant: "outline" }, { default: () => "Outline" }),
        h(Badge, { variant: "ghost" }, { default: () => "Ghost" }),
        h(Badge, { variant: "link" }, { default: () => "Link" }),
      ]);
  },
});
